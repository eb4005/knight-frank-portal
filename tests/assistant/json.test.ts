import { expect, it } from "vitest";
import { lastJsonObject } from "@/lib/assistant/json";

it("reads the object from an AI answer, however it is wrapped", () => {
  expect(lastJsonObject('{"a":1}')).toBe('{"a":1}');
  expect(lastJsonObject('```json\n{"a":{"b":2}}\n```')).toBe('{"a":{"b":2}}');
  expect(lastJsonObject('{"a":1}\n\n{"a":2}')).toBe('{"a":2}');
  expect(lastJsonObject('{"q":"a } \\" { b"}')).toBe('{"q":"a } \\" { b"}');
  expect(lastJsonObject('{"a":1} {"a":')).toBe('{"a":1}');
  expect(lastJsonObject("no json here")).toBeNull();
});
