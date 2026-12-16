import { test, expect, vi, afterEach } from "vitest";
import {
  advance,
  classify,
  type Status,
  type Progress,
} from "../apps/home/src/timer";
import { observe, launch, evidence } from "../apps/home/src/samsung";
import { homeRule } from "../scripts/smartthings-home";

const clock = Date.UTC(2026, 11, 18, 4, 0);
const sample = (name = "com.samsung.tv.csfs", at = clock): Status => ({
  switch: { switch: { value: "on" } },
  tvChannel: {
    tvChannelName: { value: name, timestamp: new Date(at).toISOString() },
    tvChannel: { value: "" },
  },
  "samsungvd.mediaInputSource": { inputSource: { value: "dtv" } },
});
const access = {
  SMARTTHINGS_PAT: "test-only",
  TV_DEVICE: "00000000-0000-0000-0000-000000000000",
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Exercise the generated commands and guards using synthetic reports. Only
// Samsung can verify the actual scheduler, attribute encoding and app launch.
test("native rule polls only while on and waits for both refreshes", () => {
  const tv = access.TV_DEVICE;
  expect(() => homeRule("")).toThrow();
  const rule = homeRule(tv);
  const [poll, timer] = rule.actions;
  expect(poll.every.interval).toEqual({
    value: { integer: 1 },
    unit: "Minute",
  });
  expect(poll.every.actions[0].if.equals.right.string).toBe("on");
  expect(poll.every.actions[0].if.then[0].command.commands[0].command).toBe(
    "refresh",
  );
  expect(timer.if.remains.duration).toEqual({
    value: { integer: 300 },
    unit: "Second",
  });
  expect(
    timer.if.remains.and.map((c: Equality) => c.equals.left.device.trigger),
  ).toEqual(["Always", "Always"]);
  const [refresh, delay, first] = timer.if.then[0].if.then;
  const [again, settle, final] = first.if.then;
  expect(refresh.command.commands[0].command).toBe("refresh");
  expect(again).toEqual(refresh);
  expect(delay.sleep.duration).toEqual({
    value: { integer: 15 },
    unit: "Second",
  });
  expect(settle.sleep.duration).toEqual({
    value: { integer: 10 },
    unit: "Second",
  });
  expect(first.if.and).toEqual(final.if.and);
  expect(final.if.then).toEqual([
    {
      command: {
        devices: [tv],
        commands: [
          {
            component: "main",
            capability: "custom.launchapp",
            command: "launchApp",
            arguments: [
              { string: "AmbientOS1.AmbientOS" },
              { string: "AmbientOS" },
            ],
          },
        ],
      },
    },
  ]);
  expect(JSON.stringify(rule).match(/"command":"launchApp"/g)).toHaveLength(1);
});

type Equality = {
  equals: {
    left: {
      device: { capability: string; attribute: string; trigger: string };
    };
    right: { string: string };
  };
};
test("both native rule guards reject other screens, power off and reported media", () => {
  const timer = homeRule(access.TV_DEVICE).actions[1].if;
  const first = timer.then[0].if.then[2].if;
  const final = first.then[2].if;
  for (const stage of [first, final]) {
    const matches = (status: Status) => {
      const eq = ({
        equals: {
          left: { device: d },
          right,
        },
      }: Equality) =>
        status[d.capability]?.[d.attribute]?.value === right.string;
      return stage.and.every(
        (condition: Equality | { not: { or: Equality[] } }) =>
          "not" in condition ? !condition.not.or.some(eq) : eq(condition),
      );
    };
    expect(matches(sample())).toBe(true);
    expect(matches(sample("org.tizen.netflix-app"))).toBe(false);
    expect(matches(sample("AmbientOS1.Display"))).toBe(false);
    expect(matches({ ...sample(), switch: { switch: { value: "off" } } })).toBe(
      false,
    );
    expect(
      matches({
        ...sample(),
        "samsungvd.mediaInputSource": { inputSource: { value: "HDMI1" } },
      }),
    ).toBe(false);
    const broadcast = sample();
    broadcast.tvChannel.tvChannel.value = "101";
    expect(matches(broadcast)).toBe(false);
    for (const value of [
      "playing",
      "paused",
      "buffering",
      "rewinding",
      "fast forwarding",
    ]) {
      expect(
        matches({ ...sample(), mediaPlayback: { playbackStatus: { value } } }),
      ).toBe(false);
    }
  }
});
test("only fresh explicit Home, never a cached label, counts", () => {
  expect(classify(sample(), clock, clock + 12000)).toBe("home");
  for (const name of [
    "org.tizen.netflix-app",
    "YouTube",
    "Prime Video",
    "News HD",
    "AmbientOS1.Display",
    "arbitrary",
    "",
  ]) {
    expect(classify(sample(name), clock, clock)).not.toBe("home");
  }
  const unsafe: Status[] = [
    { switch: { switch: { value: "off" } } },
    { tvChannel: { tvChannelName: { value: "com.samsung.tv.csfs" } } },
    { tvChannel: { ...sample().tvChannel, tvChannel: { value: "12" } } },
    { "samsungvd.mediaInputSource": { inputSource: { value: "HDMI1" } } },
    { mediaPlayback: { playbackStatus: { value: "paused" } } },
    { mediaPlayback: { playbackStatus: { value: "playing" } } },
  ];
  for (const change of unsafe)
    expect(classify({ ...sample(), ...change }, clock, clock)).not.toBe("home");
  expect(classify(sample(), clock + 1, clock + 2)).toBe("stale");
  expect(classify(sample(), clock, clock + 16000)).toBe("stale");
});
test("channel changes are distinguishable without persisting app labels", () => {
  const before = sample("org.tizen.netflix-app", clock - 60000);
  const after = sample();
  expect(evidence(before, after, clock)).toEqual({
    changed: true,
    freshChannel: false,
    freshSource: false,
    freshPlayback: false,
    freshPower: false,
    freshFields: 1,
  });
  expect(evidence(after, after, clock).freshFields).toBe(0);
  expect(evidence(after, after, clock).changed).toBe(false);
});
test("300 seconds minimum, interrupted intervals reset, launch latches once", () => {
  let p: Progress = {};
  for (const at of [0, 60000, 120000, 180000, 240000, 299999]) {
    p = advance(p, "home", at);
    expect(p.latched).toBe(false);
  }
  for (const reason of ["unknown", "stale", "other", "off", "media"] as const)
    expect(advance(advance(p, reason, 300000), "home", 360000).since).toBe(
      360000,
    );
  expect(advance(p, "home", 410000).since).toBe(410000);
  const done = advance(p, "home", 300000);
  expect(done.latched).toBe(true);
  expect(advance(advance(done, "unknown", 360000), "home", 420000)).toEqual({
    latched: true,
  });
  expect(advance(done, "other", 480000)).toEqual({});
});
test("a late Netflix switch blocks the five-minute timer even if Home stays cached", () => {
  let progress: Progress = {};
  for (const seconds of [0, 60, 120, 180, 240]) {
    const at = clock + seconds * 1000;
    progress = advance(progress, classify(sample(undefined, at), at, at), at);
  }
  expect(progress.since).toBe(clock);
  // At 290 seconds the viewer opens Netflix. Either check may see old data.
  const cached = sample(undefined, clock + 240000);
  const netflix = sample("org.tizen.netflix-app", clock + 290000);
  for (const first of [cached, netflix]) {
    const at = clock + 300000;
    const next = advance(progress, classify(first, at, at), at);
    expect(next).toEqual({});
    const retry = at + 15000;
    for (const second of [cached, netflix]) {
      expect(advance(next, classify(second, retry, retry), retry)).toEqual({});
    }
    // A fresh return to Home must start a new five-minute interval.
    expect(advance(next, "home", retry)).toEqual({
      since: retry,
      last: retry,
      latched: false,
    });
  }
});

test("Samsung refresh acceptance does not count as a fresh Home report", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(clock);
  const send = vi.fn(async (_url: string, options: RequestInit) =>
    options.method === "POST"
      ? Response.json({ results: [{ status: "ACCEPTED" }] })
      : Response.json({
          components: { main: sample(undefined, clock - 60000) },
        }),
  );
  vi.stubGlobal("fetch", send);
  const promise = observe(access);
  await vi.advanceTimersByTimeAsync(12001);
  expect(await promise).toBe("stale");
  expect(send).toHaveBeenCalledTimes(3);
  expect(send.mock.calls[1][1].body).toContain('"command":"refresh"');
  expect(JSON.stringify(send.mock.calls)).not.toContain("launchApp");
});
test("off TV receives no commands, and an expired token stops polling", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        components: { main: { switch: { switch: { value: "off" } } } },
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", send);
  expect(await observe(access)).toBe("off");
  await expect(observe(access)).rejects.toMatchObject({
    reason: "credentials",
  });
  expect(send.mock.calls.map((c) => c[1].method)).toEqual(["GET", "GET"]);
});
test("launch uses the tested app ID rather than its status label", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(Response.json({ results: [{ status: "ACCEPTED" }] }));
  vi.stubGlobal("fetch", send);
  await launch(access);
  expect(JSON.parse(send.mock.calls[0][1].body).commands).toEqual([
    {
      component: "main",
      capability: "custom.launchapp",
      command: "launchApp",
      arguments: ["AmbientOS1.AmbientOS", "AmbientOS"],
    },
  ]);
});
