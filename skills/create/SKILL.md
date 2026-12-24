---
name: create
description: "New code files: \"create a component\", or any new code file, including one a plan step adds. Creates the file from a named model file and the conventions read from it. For tests of working code, use write-tests. For rules and skills, use rule-author."
---

# Creating a new file

When editing, the surrounding code shows the pattern. A new file has nothing
in it yet to copy, so name the model file, the existing file being copied,
and say where each convention came from, before writing anything.

## 1. Name the model file

```
Model: <path>
```

It is the nearest existing file of the same kind. Look in this order, and
stop at the first hit:

1. The same folder.
2. The most recently added file of that kind. Run this from the app's
   folder, and take the newest path that still exists:
   `git log --relative --diff-filter=A --name-only --format=%ad --date=short -- '*<suffix of that kind>' | head -15`

With no file of that kind in the app, say so, recommend a structure to start
from, and ask the user before writing.

Copy one model file, never an average of several: averaging two patterns
invents a third that exists nowhere. When two generations of the pattern are
both present, show both with the dates they arrived, recommend the newer,
and ask the user.

In a React project with a React skill installed, load it for its examples.
Paths, imports, names and helpers still come from the model file.

## 2. Fill the convention table

Fill it before any code. Every row gets a `file:line` in a file that already
exists.

| Convention | What this repo does | Read from |
|---|---|---|
| Folder and filename casing | | |
| Export style: named or default, one per file | | |
| Naming of the thing itself | | |
| Public shape: params, props, types, exported or not | | |
| Errors and logging | | |
| Doc comments: where, and how much | | |
| Test file: location and name | | |
| **What else must change for this file to be reached** | | |

Add these rows when it renders UI:

| Convention | What this repo does | Read from |
|---|---|---|
| How styles are applied | | |
| How user-visible text is produced: mechanism and namespace | | |
| How tests find elements | | |
| Where state lives, and the store's shape | | |

- **`None` means the repo doesn't do it, and needs the search that proved
  it:** `None: grepped "useTranslation|i18n" across src/, 0 hits`.
- **The reachability row matters most.** A file nothing imports is the
  common failure: the component missing from `index.ts`, the route never
  registered, the locale key never added, the handler never wired. Name every
  file that has to change for the new one to run.
- **When the model file and the nearest file in the same folder disagree,**
  show both rows, recommend one with its reason, and ask the user.

## 3. When there is no precedent

When a row has nothing to point at, say so, name the closest file you found,
and say this file sets the precedent. Never present an invented convention
as the repo's own style.

## 4. Write it

Copy the model file's structure. Then check both directions:

- **Anything the model file has that the new file leaves out is a
  deletion.** Name it and say why.
- **Anything in the new file the model file lacks needs a reason** from the
  task.

When the new code has logic with clear inputs and outputs, `tdd` comes before
this step, and `write-tests` covers what goes inside the test.

## 5. List the differences

List every place the finished file differs from its model file, one line
each with the reason. `None` is the expected answer: a long list means the
model file was wrong or the new file drifted.

## 6. Prove it is reached

Run the repo's type check and lint, plus one command that shows the new file
is reached: its test, or the import resolving. Show the output. A file that
compiles but nothing loads is not finished.

## Report

```markdown
## Model file
<path>, and why this one

## Conventions
<the table, every row with a file:line>

## No precedent for
<rows where this file sets the precedent, or None>

## Files created or changed
<including everything the reachability row named>

## Differences from the model file
<one line each with a reason, or None>

## Proof it is reached
<command and output>
```
