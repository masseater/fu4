import { Effect } from "effect";
import { TestClock } from "effect/testing";

/** @hime5 fu4-upstream-cases.passing-time.real-moment */
const realMoment = TestClock.withLive(Effect.sleep("20 millis"));

/** @hime5 fu4-upstream-cases.passing-time.seconds-passing */
const secondsPassing = realMoment.pipe(
  Effect.andThen(TestClock.adjust("1 second")),
  Effect.forever,
);

/** @internal */
export const throughWaits = <Failure, Requirements>(
  body: Effect.Effect<void, Failure, Requirements>,
): Effect.Effect<void, Failure, Requirements> => Effect.raceFirst(body, secondsPassing);
