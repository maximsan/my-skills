---
name: using-zod
description: "Zod: write or change a schema, validate outside data with a schema, or format a parse error, using the latest stable Zod API."
---

# Using Zod

Use this skill in a project that already uses Zod. An agent tends to write
the older Zod API from memory. This skill gives the current form of each,
so the code compiles and its validation rejects what it should.

## 1. Check the installed version

Compare the project's installed Zod with npm's latest stable release:
`npm ls zod` and `npm view zod version`. When the project is behind, tell the
user, and upgrade only after their yes. Never install a beta or canary
version. When the project stays on Zod 3, skip step 2 and follow
[the Zod 3 docs](https://v3.zod.dev).

## 2. Write with the current API

This list was checked against Zod 4.6.7 and the
[migration guide](https://zod.dev/v4/changelog) on 2026-12-10. When the
installed Zod is newer, read that guide first, and tell the user this list
may be out of date.

**Ignored at runtime.** TypeScript rejects these old forms. In plain
JavaScript they still run, and Zod ignores them, so the bug shows only when
the code runs.

| Old | What Zod 4 does with it | Current |
|---|---|---|
| `z.string({ invalid_type_error: "…", required_error: "…" })` | uses its default message | `z.string({ error: (issue) => issue.input === undefined ? "Required" : "Not a string" })` |
| `{ errorMap: … }` | uses its default message | `{ error: … }` |
| `error.errors` | returns `undefined` | `error.issues` |
| `.refine(check, (value) => ({ message: "…" }))` | uses its default message | `.refine(check, { error: (issue) => "…" })` |
| `ctx.path` inside `.superRefine()` | returns `undefined` | Pass `path` in the issue given to `ctx.addIssue()` |

**Removed:** the old form is gone or fails type-checking.

| Old | Current |
|---|---|
| `z.string().ip()`, `.cidr()` | `z.ipv4()` or `z.ipv6()`; `z.cidrv4()` or `z.cidrv6()` |
| `z.function().args(…).returns(…)` | `z.function({ input: […], output: … })` |
| `z.record(valueSchema)` | `z.record(z.string(), valueSchema)` |

**Deprecated or legacy:** the old form still works. Write the current form in
new code, and leave working old code alone unless the user asks.

| Old | Current |
|---|---|
| `z.string().email()`, `.url()`, `.uuid()`, `.datetime()` | `z.email()`, `z.url()`, `z.uuid()`, `z.iso.datetime()` |
| `z.number().int()` | `z.int()` |
| `{ message: "…" }` | `{ error: "…" }` |
| `error.flatten()`, `error.format()` | `z.flattenError(error)`, `z.treeifyError(error)`; `z.prettifyError(error)` for one readable string |
| `.strict()`, `.passthrough()` | `z.strictObject({ … })`, `z.looseObject({ … })` |
| `a.merge(b)` | `a.extend(b.shape)` |
| `z.nativeEnum(Color)` | `z.enum(Color)` |

**Same code, new behaviour:**

- `.default(value)`:
  - Old: Zod parsed `value`, so it had to match the input type.
  - New: Zod returns `value` as it is, so it must match the output type.
  - To parse it as before, use `.prefault(value)`.
- A missing key whose schema is `z.coerce.string()`, `z.coerce.boolean()`,
  `z.unknown()` or `z.any()`:
  - Old: the key passed.
  - New: parsing fails. Add `.optional()` or `.default(…)` when the key may
    be absent.
- `z.preprocess()` accepts any input, so the input type TypeScript infers
  from it, `z.input<>`, is `unknown`. When a form library reads its types
  from `z.input<>`, give the preprocessing function's parameter a type, such
  as `(value: string | undefined) => value?.trim()`.

## 3. Take types from the schema

Write `type Contact = z.infer<typeof contactSchema>` instead of a second,
hand-written type.

For anything this list doesn't cover, read [zod.dev](https://zod.dev).
