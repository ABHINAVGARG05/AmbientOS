import { classify, isOn, type Status, type Screen } from "./timer";

export type Access = { SMARTTHINGS_PAT: string; TV_DEVICE: string };
export class SamsungError extends Error {
  constructor(
    readonly reason: "credentials" | "rate-limit" | "unavailable",
    readonly detail = "configuration",
  ) {
    super(reason);
  }
}
async function request(env: Access, path: string, command?: object) {
  if (!/^[a-f0-9-]{36}$/i.test(env.TV_DEVICE) || !env.SMARTTHINGS_PAT)
    throw new SamsungError("credentials");
  const r = await fetch(
    "https://api.smartthings.com/v1/devices/" + env.TV_DEVICE + path,
    {
      method: command ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + env.SMARTTHINGS_PAT,
        "Content-Type": "application/json",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(9000),
      body: command
        ? JSON.stringify({ commands: [{ component: "main", ...command }] })
        : undefined,
    },
  ).catch((error: unknown) => {
    const category =
      error instanceof Error && /header|character/i.test(error.message)
        ? "invalid-header"
        : error instanceof Error && /timeout|abort/i.test(error.name)
          ? "timeout"
          : "network";
    throw new SamsungError("unavailable", path + "-" + category);
  });
  if (!r.ok)
    throw new SamsungError(
      r.status === 401 || r.status === 403
        ? "credentials"
        : r.status === 429
          ? "rate-limit"
          : "unavailable",
      path + "-" + r.status,
    );
  return r;
}
async function status(env: Access) {
  const data = await (
    await request(env, "/status")
  )
    .json<{ components: { main: Status } }>()
    .catch(() => {
      throw new SamsungError("unavailable", "status-format");
    });
  if (!data?.components?.main)
    throw new SamsungError("unavailable", "missing-main");
  return data.components.main;
}
async function send(env: Access, command: object) {
  const result = await (
    await request(env, "/commands", command)
  )
    .json<{ results: { status: string }[] }>()
    .catch(() => {
      throw new SamsungError("unavailable", "command-format");
    });
  if (!["ACCEPTED", "COMPLETED"].includes(result.results?.[0]?.status))
    throw new SamsungError(
      "unavailable",
      result?.results?.length ? "command-rejected" : "command-unconfirmed",
    );
}
export type Evidence = {
  changed: boolean;
  freshChannel: boolean;
  freshSource: boolean;
  freshPlayback: boolean;
  freshPower: boolean;
  freshFields: number;
};
export function evidence(
  before: Status,
  after: Status,
  start: number,
): Evidence {
  const fresh = (name: string, key: string) =>
    Date.parse(after[name]?.[key]?.timestamp ?? "") >= start &&
    after[name][key].timestamp !== before[name]?.[key]?.timestamp;
  return {
    changed:
      before.tvChannel?.tvChannelName?.value !==
      after.tvChannel?.tvChannelName?.value,
    freshChannel: fresh("tvChannel", "tvChannel"),
    freshSource: fresh("samsungvd.mediaInputSource", "inputSource"),
    freshPlayback: fresh("mediaPlayback", "playbackStatus"),
    freshPower: fresh("switch", "switch"),
    freshFields: Object.entries(after).reduce(
      (n, [k, v]) => n + Object.keys(v).filter((a) => fresh(k, a)).length,
      0,
    ),
  };
}
export async function observe(
  env: Access,
  collect?: (e: Evidence) => void,
): Promise<Screen> {
  const before = await status(env);
  if (!isOn(before))
    return before.switch?.switch?.value === "off" ? "off" : "unknown";
  const start = Date.now();
  await send(env, { capability: "refresh", command: "refresh", arguments: [] });
  await new Promise((resolve) => setTimeout(resolve, 12000));
  const after = await status(env);
  collect?.(evidence(before, after, start));
  const screen = classify(after, start, Date.now());
  if (
    screen === "home" &&
    after.tvChannel.tvChannelName.timestamp ===
      before.tvChannel?.tvChannelName?.timestamp
  )
    return "stale";
  return screen;
}
export async function launch(env: Access) {
  await send(env, {
    capability: "custom.launchapp",
    command: "launchApp",
    arguments: ["AmbientOS1.AmbientOS", "AmbientOS"],
  });
}
