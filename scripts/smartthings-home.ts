// Generate the native SmartThings rule locally. No network access or credentials.
export function homeRule(tv: string) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(tv))
    throw new Error("Expected a single TV device ID");
  const target = { devices: [tv], component: "main" };
  type Trigger = "Never" | "Always";
  const eq = (
    capability: string,
    attribute: string,
    string: string,
    trigger: Trigger = "Never",
  ) => ({
    equals: {
      left: { device: { ...target, capability, attribute, trigger } },
      right: { string },
    },
  });
  const command = (capability: string, name: string, ...args: string[]) => ({
    command: {
      devices: [tv],
      commands: [
        {
          component: "main",
          capability,
          command: name,
          ...(args.length && { arguments: args.map((string) => ({ string })) }),
        },
      ],
    },
  });
  const duration = (integer: number) => ({
    value: { integer },
    unit: "Second",
  });
  const sleep = (seconds: number) => ({
    sleep: { duration: duration(seconds) },
  });
  const on = (trigger?: Trigger) => eq("switch", "switch", "on", trigger);
  const home = (trigger?: Trigger) =>
    eq("tvChannel", "tvChannelName", "com.samsung.tv.csfs", trigger);
  const refresh = command("refresh", "refresh");
  const launch = command(
    "custom.launchapp",
    "launchApp",
    "AmbientOS1.AmbientOS",
    "AmbientOS",
  );
  // The TV reports null playbackStatus on Home. Exclude all known active
  // states, including paused streams. A cached Home label can still be wrong.
  const conflicts = [
    "playing",
    "paused",
    "fast forwarding",
    "rewinding",
    "buffering",
  ].map((state) => eq("mediaPlayback", "playbackStatus", state));
  const checks = [
    on(),
    home(),
    eq("samsungvd.mediaInputSource", "inputSource", "dtv"),
    eq("tvChannel", "tvChannel", ""),
    { not: { or: conflicts } },
  ];
  const guarded = <T extends unknown[]>(...then: T) => ({
    if: { and: checks, then },
  });
  return {
    name: "AmbientOS - 5 minutes on Home",
    actions: [
      {
        every: {
          interval: { value: { integer: 1 }, unit: "Minute" },
          actions: [{ if: { ...on(), then: [refresh] } }],
        },
      },
      {
        if: {
          remains: {
            and: [on("Always"), home("Always")],
            duration: duration(300),
          },
          then: [
            {
              if: {
                and: [on(), home()],
                then: [
                  refresh,
                  sleep(15),
                  guarded(refresh, sleep(10), guarded(launch)),
                ],
              },
            },
          ],
        },
      },
    ],
  } as const;
}
