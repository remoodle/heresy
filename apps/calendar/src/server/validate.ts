import * as Schema from "effect/Schema";

/** A server function validator whose error is a readable sentence instead of a list of issues. */
export function validate<S extends Schema.ConstraintDecoder<unknown>>(schema: S) {
  const standard = Schema.toStandardSchemaV1(schema)["~standard"];

  return (input: S["Encoded"]): S["Type"] => {
    const result = standard.validate(input);

    if (result instanceof Promise) {
      throw new TypeError("Server function inputs are validated synchronously.");
    }

    if (result.issues) {
      throw new Error(result.issues[0]?.message ?? "Check your input.");
    }

    return result.value;
  };
}
