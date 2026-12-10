---
name: using-zod
description: "Zod: write or change a schema, validate outside data with a schema, or format a parse error, using the latest stable Zod API."
---

# Using Zod

Use this skill in a project that already uses Zod. It replaces the older Zod
API an agent remembers with the current one, so the code compiles, and fails
where it should.

## 1. Check the installed version

Compare the project's installed Zod with npm's latest stable release:
`npm ls zod` and `npm view zod version`. When the project is behind, tell the
user, and upgrade only after their yes. Never install a beta or canary
version.

## 2. Write with the current API

Checked against Zod 4.6.7 and the [migration guide](https://zod.dev/v4/changelog)
on 2026-12-10. When the installed Zod is newer, read that guide first, and
tell the user this list may be out of date.

**Silent in Zod 4:** these old forms raise no error, so the bug shows only
at runtime.

| Old | Current |
|---|---|
| `z.string({ invalid_type_error: "…", required_error: "…" })`: ignored | `z.string({ error: (issue) => issue.input === undefined ? "Required" : "Not a string" })` |
| `error.errors`: `undefined` | `error.issues` |
| `.refine(check, (value) => ({ message: "…" }))`: the function is ignored | `.refine(check, { error: (issue) => "…" })` |
| `ctx.path` inside `.superRefine()`: `undefined` | Pass `path` in the issue given to `ctx.addIssue()` |

**Replaced:**

| Old | Current |
|---|---|
| `z.string().email()`, `.url()`, `.uuid()`, `.datetime()` | `z.email()`, `z.url()`, `z.uuid()`, `z.iso.datetime()` |
| `z.string().ip()`, `.cidr()` | `z.ipv4()` or `z.ipv6()`; `z.cidrv4()` or `z.cidrv6()` |
| `z.number().int()` | `z.int()` |
| `{ message: "…" }` | `{ error: "…" }` |
| `{ errorMap: … }` | `{ error: … }` |
| `error.flatten()`, `error.format()` | `z.flattenError(error)`, `z.treeifyError(error)`; `z.prettifyError(error)` for one readable string |
| `.strict()`, `.passthrough()` | `z.strictObject({ … })`, `z.looseObject({ … })` |
| `a.merge(b)` | `a.extend(b.shape)` |
| `z.nativeEnum(Color)` | `z.enum(Color)` |
| `z.record(valueSchema)` | `z.record(z.string(), valueSchema)` |
| `z.function().args(…).returns(…)` | `z.function({ input: […], output: … })` |

**Same code, new behaviour:**

- `.default(value)` returns `value` without parsing it, so `value` must
  match the output type. For the old behaviour, parsing the default, use
  `.prefault(value)`.
- A missing key whose schema is `z.coerce.*`, `z.unknown()` or `z.any()` now
  fails. Add `.optional()` or `.default(…)` when the key may be absent.
- `z.preprocess()` takes any input, so `z.input<>` of it is `unknown`. Give
  the preprocessing function's parameter a type, such as
  `(value: string | undefined) => value?.trim()`, when a form library reads
  its types from `z.input<>`.

## 3. Take types from the schema

Write `type Contact = z.infer<typeof contactSchema>` instead of a second,
hand-written type.

For anything this list doesn't cover, read [zod.dev](https://zod.dev).
