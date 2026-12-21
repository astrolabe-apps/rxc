# Forms v2 — key interfaces

Status: **built.** Goals, and the reasoning behind everything here, are in
[`FORMS-V2-GOALS.md`](./FORMS-V2-GOALS.md). The contract is `@rx-controls/forms-react`, the
loader `@rx-controls/forms-json`, and the implementations `forms-html`, `forms-mui`,
`forms-antd`, `forms-fluent` and `forms-native`; their generated reference (`rush docs`) is the API documentation, and this is the
design and its reasons.

It was worked out on a throwaway build, `poc/forms-v2`: the boundaries, the containers, the
staged edit and a JSON loader, each in four implementations (plain HTML, MUI, Ant, Mantine),
plus third-party widgets reusing each one's chrome. Everything below marked **(built)** is a
change that build forced, and "README finding N" cites its README for the long form. The build
was removed in phase 5 of [`FORMS-V2-PLAN.md`](./FORMS-V2-PLAN.md); the README is readable at
the commit before: `git show a087d03:poc/forms-v2/README.md`. Mantine was not carried into the
packages. What the build never touched — Base UI — is listed under *Still open*.

The shape is JSX-first: these are the types a hand-written form is built from. JSON is
downstream — each section ends with **From JSON**, saying what the loader's translator produces
for it. No type here mentions `ControlDefinition` **or `SchemaField`** except `FormNode`, which
only the loader makes.

**One rule throughout:** every prop is a `FormProp`, except the three that cannot be — `field`
(the binding), `id` (stable by construction) and `children`.

## What a boundary is

The organising idea, used throughout. **Every component an author writes in a form is a
boundary.**

A boundary is the wrapper that `fieldRenderer` / `groupRenderer` / `actionRenderer` /
`displayRenderer` generates around an implementation. The author writes the boundary; the
implementation is what actually draws.

```
<TextField field={f.$.name} required label="Name" />   ← the boundary (generated)
  │  resolve FormProps · register validators · attach to the nearest validation scope
  │  apply presence · resolve look and style · wrap design-mode chrome · resolve the implementation
  └── <TextFieldImpl {...resolved} />                  ← the implementation (html / MUI / native)
```

**Everything the framework guarantees happens in the boundary and nowhere else.** That is why
an implementation cannot drop a validator — it never receives one — and why a third-party
renderer gets `silent`, design mode and the cascade without knowing they exist. It is also why
a custom renderer is not a special case: `fieldRenderer(MyImpl)` produces the same wrapper as
`fieldRenderer({ key: "textfield" })`, differing only in how the implementation is found.

This includes the structural wrappers — a hidden region is a chrome-less group with a
`hidden` prop (§8), a repeated row is a collection boundary (§8). Anything that governs a
region of a form has to *bind* to it, or validators, `clearHidden` and the locks go missing at
exactly the place an author would expect them.

---

## 1. Reactive props

```ts
type FormProp<T> = T | ((rc: ReadContext) => T) | Control<T>;

/** Resolve in the *consuming* component's tracking window, never the dispatcher's. */
function getProp<T>(rc: ReadContext, p: FormProp<T> | undefined): T | undefined;
```

Read-only by construction — a value the renderer *writes* is a `Control<T>` binding, never a
`FormProp`. Discrimination checks `Control` first, then `typeof === "function"`, so
`FormProp<SomeFn>` is unsupported; nothing needs it.

`getProp`, not `use…`: it takes an `rc` and returns a value, with no React involved, and a
`use` prefix on a non-hook trips `react-hooks/rules-of-hooks`. Both it and `FormProp` belong in
the **non-React** layer alongside `fieldState` — React only ever supplies the `rc`.

**From JSON:** this is where the expression engine terminates, and the build confirms it —
`$scripts`, `dynamic`, `EntityExpression` and jsonata get no further than the loader. A literal
`renderOptions.x` becomes `T`; a **synchronous** expression becomes `(rc) => …` closing over the
evaluator, read in the consumer's own tracking window.

**The `Control<T>` arm is what makes an async expression expressible (built).** `(rc) => T` has
to return now, and jsonata cannot: it evaluates into a `Control<T>`, and the prop *is* that
control. Drop that arm of the union and async expressions need a second mechanism — which, at
418 jsonata uses across 40 of 80 forms, would not be a corner. Composition works uniformly over
both arms, so inverting a `Visible` expression into a `hidden` prop is just
`(rc) => !getProp(rc, expr)` and never has to know which kind it wrapped.

## 2. Looks and styles

The full design, and what building it found, is [`FORMS-V2-LOOKS.md`](./FORMS-V2-LOOKS.md); this
is the contract's side of it. The contract used to carry legacy's class slots (`className`,
`textClassName`, `shellClassName`, `labelClassName`, `labelTextClassName`, a radio's three
per-option classes) and an action's `variant`; they are retired — a class string is a web
idea — and Forms v2 had no adopters, so there is no alias.

A boundary carries **a name, not a style**:

```ts
look?: FormProp<LookName | readonly LookName[] | undefined>;   // every boundary that draws
style?: FormProp<PortableStyle | undefined>;                    // the control element, for the rare one-off
shellStyle?: FormProp<PortableStyle | undefined>;               // its wrapper
```

- **`look`** is resolved by the implementation's theme, in its own terms: classes on the web,
  React Native styles on a device, props and `sx` under a component library. A list is layered in
  order (`["primary", "wide"]`). `LookName` is typed by augmentation of `FormLooks`. A name the
  theme lacks draws the base look, with a development warning.
- **A look has parts**, named for the elements they style: `shell`, `control`, `text`, `label`,
  `labelText`, `icon`, and a radio's `entry` / `selected` / `notSelected`. Container and text stay
  two parts for the reason they were two slots: on React Native text styles do not cascade from a
  `View`, so the words need their own.
- **`style` / `shellStyle`** are a portable subset of CSS — what means the same on the web and on
  React Native (numbers are logical units; colours may be theme tokens, `$accent`). Applied after
  the look, so they win.
- **A part may be a function of `LookState`** (`invalid`, `disabled`, `focused`, `pressed`,
  `hovered`, `width`) — state is data the implementation hands in, in every implementation, so a
  breakpoint or a pressed colour is written one way and never needs a variant a platform lacks.
  `useLookWidth` tracks the window only for a look that asks.
- **A form can bring its own looks.** The JSON loader derives one from each distinct combination of
  a legacy control's class slots and provides it through `FormLooksProvider`; an implementation
  looks a name up in its theme first and the form's looks second. Only a class-based
  implementation (html) can draw one a form brings as classes.
- **Not a cascade.** A look styles the boundary it is on, not its descendants; React Native has
  none, and a look has to mean the same on both.
- **An action's emphases are looks:** `primary`, `secondary`, `link` and `group` (no button
  chrome — the action is a pressable wrapper), `secondary` the default and the fallback.
- **`ClassValue`** survives, but as the value of one *part* of a class-based look (html's), with
  `{ replace }` for legacy's `"@ "`; `combineClass` layers two. It is no longer an author's prop.

**From JSON (built):** the five legacy slots (and a radio's three per-option classes) become one
look, named by the classes (`body`, or `look-` and a hash). The `"@ "` prefix, which means
*replace rather than merge* and accounts for about a third of class usage in the corpus,
becomes a `{ replace }` part.

## 3. The binding

```ts
/** The binding is a core control — nothing wraps it. */
type Binding<T> = Control<T>;

interface FieldState {
  disabled: boolean;
  readOnly: boolean;
  touched: boolean;
  dirty: boolean;
  errors: string[];
}

/** Control + the scope the field is rendered in. A boundary calls it with the scope it narrowed. */
function fieldState<T>(rc: ReadContext, control: Control<T>, scope: ScopeState): FieldState;
/** The same, against the scope at the calling component's position. */
function useFieldState<T>(rc: ReadContext, control: Control<T>): FieldState;
```

Presence is **not** on `FieldState`: by the time an implementation runs, presence is always
`rendered` — the boundary handled the other two. Design mode showing a hidden field is
`useDesignMode()`, not a value that is constant in production.

`state` cannot be answered from the `Control` alone (**built**): `readOnly` has no home there,
and `disabled` has to fold in the enclosing scope's. So it is a function of the control **and**
the scope the field is rendered in. The boundary computes it with the scope it just narrowed and
**publishes that scope** around the implementation, so an implementation's `useFieldState`
agrees with the boundary that dispatched it — and so do the rows of a collection, which before
this read the scope *outside* their collection.

**There is no handle around the control (built, then removed).** The first cut had
`FormField<T>` = `{ control, state(rc), $ }`: `$` a typed mirror of `control.fields`, `state` a
method, both there so a scope captured at *bind* time travelled with the binding through
navigation. The case it was built for — a staged-edit draft, rendered by a host outside the
region it came from, still honouring that region's lock — did not survive scrutiny. A collection
that honours the cascade disables Edit under a lock, so a session cannot begin locked; when the
lock arrives *during* a session the right behaviour is for the dialog to close, not for a visible
draft to turn read-only; and for `silent` the handle was actively wrong, blanking a dialog the
moment the user switched tabs. The build's README, finding 19, has the measurements. What
remained of the handle was `Control<T>` plus a helper, so that is the contract. The dialog reads
the scope where it renders, like everything else; the region's lock reaches the session through
the collection boundary (§8).

`focused` and `filled` are not here either, though several UI libraries publish them alongside
the rest. They are the frame's business, not the form's — see `FrameState` in §7.

```ts
interface FormNode {
  readonly control: Control<unknown>;
  readonly definition: ControlDefinition;
  children(rc: ReadContext): FormNode[];
  /** Checked narrowing. Throws naming the path and both types — never a bare cast. */
  at<T>(path: string): Control<T>;
}
```

**No `schema` on the binding (built).** Nothing at this layer reads one: a label is a prop —
the author writes it, the loader passes `displayName` — options are a prop on the widgets that
have them, and validators are declared at the usage, never inherited from the field.

**Options, built.** The contract declares its own `FieldOption`, and its shape is constrained by
the format it will be fed from — `{ name, value: string | number }`, not `{ label, id }` — or
the loader would re-map every option it passes through, for nothing. The value type is the part
that needs care: `<select>` and every library built on one speak **strings**, so the controller
restores the original by looking the string back up in the option list rather than guessing with
`Number()`, which would turn a legitimate `"3"` into `3`. Verified both ways: a numeric option
stores a number, a string option stores a string. So
`SchemaField` becomes loader-only, exactly as `ControlDefinition` already is — and typed
navigation needs none of it, because `control.fields` is typed from `T`, which is where
TypeScript was getting it from all along. `buildSchema` leaves the JSX path with it.

What is lost is free labels over a large hand-written form. That is host code — a helper that
emits pre-labelled components — not contract surface.

**From JSON:** the loader produces `FormNode`s and hands renderers a `Control`. It **creates
the binding itself** — a translator never binds one, or field semantics could register below
the renderer and be dropped. `at<T>` is the untyped seam every translator crosses.

**Field references need a cursor, and it is the loader's (built).** A `Control` alone cannot
answer two things the format asks: `../x` needs a parent, and a jsonata expression inside an
array row needs the path from the root. So the loader threads a `DataScope` — control, schema
fields, parent, path — alongside the control, and resolves a definition's `field` through it
exactly as legacy's `dataRef` did: `a/b` into a compound, `..` to the parent scope, `.` the
scope itself. Rows get legacy's two-level chain (the array, then the element), which is what
makes the corpus's `../../selectedMessages` mean the root. Expressions compile with legacy's
prefix — `pets#$i[2].(expr)` — and evaluate against the **root** through a tracked proxy, so
the scope's data is the expression's context, `$$` the form's root, `$i` the row index, and
exactly what the expression touches re-runs it. None of this reaches a boundary: a `field`
becomes a `Control<T>` at translation and a `FormProp` closes over what it read. That is the
answer to whether v2 needs a cursor — it does, on the JSON side only. Corpus: 146 `a/b`
references, 43 `../x`, 50 jsonata expressions inside rows, 10 reading `$i`, 5 reading `$$`.

**The cursor is the loader's alone — not even a translator gets one (decided, built).** The one
translator that needed a data position was the radio, whose per-option children bind where the
radio sits with `$formData.option` / `$formData.optionSelected` in scope; no host translator
touched one. So `retranslate` takes a declarative `rebuild` — `at: "child" | "own"`, `variables:
{ key, values(rc) }` (the key keeps variants apart in the per-control expression cache), and
`collectWarnings` for a repeat translation — and `DataScope` is not on the public surface. A host
that one day needs an arbitrary data position brings the operations it needs with it (README
finding 78).

**`meta` schema fields bind to a side store (built, loader-only).** Legacy hangs a `metaFields`
control off the parent's meta and binds a field flagged `meta` there, so UI state like
`showPostalAddressDetails` or `cardDetails` is never in the submitted value. The loader's
`fieldControl` does the same, with legacy's key. 75 such fields in the corpus; found by the
parity run (README finding 66).

## 4. Presence

```ts
type Presence = "rendered" | "silent" | "hidden";
```

| state | widget mounted | on screen | validates | `clearHidden` |
|---|---|---|---|---|
| `rendered` | yes | yes | yes | no |
| `silent` | **yes** | no — its container hides it | **yes** | no |
| `hidden` | no | no | no | yes |

A boundary stays mounted in all three states; the table is about its *widget*, the
implementation it renders.

**Presence is derived, never authored.** It lives in the scope context, and a component
narrows it — never widens it, so a child cannot be more visible than its parent. Two things
narrow it, and neither of them is an author writing `presence=`:

- **A `hidden` prop** on any boundary (§5) narrows to `hidden`, for that control and — on a
  group — its children. This is the authored half, one-to-one with the JSON `hidden` flag and
  with the `Visible` dynamic property, which at 599 uses across 43 forms is the most-used
  thing in the format.
- **A container implementation** narrows to `silent`: `<Tabs>` on its inactive panels, a
  wizard on pages not yet reached, a grid on rows off the current page. No author writes it;
  it is structural, which is precisely why it is a scope facet rather than a prop. Its one
  JSON counterpart is also structural: a legacy `LayoutStyle` that toggles
  `{ display: "none" }`, which the loader turns into a container (below).

That is the whole mechanism; there is no separate visibility system.

**Pending is not hidden (built).** A `hidden` prop may resolve to `undefined` — an async
expression that has not answered yet, legacy's `visible: null`. The boundary treats that as
shown, and holds every write cycle: no `clearHidden`, no `defaultValue`, no validation until
the answer lands. The first cut initialised async results to `false`, so a `Visible` expression
hid its field for one tick at mount and `clearHidden` wiped it; the parity run found this on a
few hundred fields (README finding 66).

**`inline` is a scope facet too (built).** Legacy's Inline group is prose — a bare span whose
children render with no shell and no block. A group receives opaque `children`, so the only
channel to them is the scope: `inline` sits beside `presence` and `designMode`, is set by a
`groupRenderer` built with `{ inline: true }`, and reaches an implementation as `inline` on
the field and display render props, where it means "draw a span, skip the shell". Anything a
boundary wraps its output in (the `visibility` slot, the design chrome) must be inline-safe.
README finding 60.

**A `silent` producer can be written outside the package (built).** `useBoundScope`,
`narrowScope` and `FormScopeProvider` are public, and that is all a container needs to put a
branch off screen and keep it validating — the POC's third-party `SelectChild` (legacy's
data-chosen child; zero corpus uses, so not a built-in) does it with no registry slot and no
boundary factory. It is the fourth container to build *items × presence* by hand after Tabs,
Wizard and Dialog; a shared `useSwitch(items, active)` is the obvious v2 extraction (README
finding 57).

**`silent` is real, and a tab strip is what proves it (built).** An inactive tab shows an error
marker for content that is rendering nothing, and the marker *updates live* — fix the offending
field inside the inactive tab and it clears while that tab is still off screen. Three things the
build had to get right for that, each a constraint on any container that sets `silent`:

- **Every panel is mounted, always.** A panel that never mounted registers nothing and validates
  nothing, so this forces each library's keep-mounted escape hatch on: Ant's `forceRender`,
  Mantine's `keepMounted`, and MUI, which leaves panel rendering to the caller anyway. A
  container that mounts lazily is not implementing `silent`.
- **Nothing may tear down the effects — so never `<Activity>` (decided).** `silent` lives in
  effects: validator registration, validation-scope attachment, `clearHidden`. React's
  `<Activity mode="hidden">` preserves the DOM and **destroys effects**, which is the opposite
  answer to the same question, so the two are incompatible by construction. The rule: a
  container that keeps panels mounted hides them with `display:none` (Mantine's
  `keepMountedMode="display-none"` — its default wraps them in `<Activity>`), and a form
  region a host places under `<Activity>` stops validating and is unsupported. A dev-mode guard
  is feasible and is an implementation follow-up: in a boundary's effect cleanup, a genuine
  unmount has already removed the DOM node while an `<Activity>` hide leaves it connected, so
  `ref.current?.isConnected` while presence is still `rendered` / `silent` names the misuse.
- **The panel hides itself.** Everything in a `silent` panel stays mounted, boundaries' widgets
  and plain JSX alike (next paragraph), so the container is the only thing that takes it off
  screen — `display: none` or the `hidden` attribute on an element that never changes, the same
  fix as a hidden group in §8.

`silent` exists because *unmounted is not hidden* — if it were, switching tabs would run
`clearHidden` and wipe what you typed.

**`silent` keeps its widgets, not just its boundaries (decided, built).** Every boundary hands
its `visibility` slot `visible = presence !== "hidden"`, and the action boundary, which has no
slot, renders under the same rule. The first build keyed it on `presence === "rendered"`,
so a silent boundary kept its effects and unmounted its implementation. Every inactive tab,
closed dialog and unchosen branch was then a set of empty boundaries, and all the keep-mounted
work above (`forceRender`, `keepMounted`, `display-none` mode) bought effects and nothing else.
The widget is where the state the user sees lives: focus, scroll, a half-typed composition, a
third-party control's own internals. It is lost on every tab switch, and a payment iframe
reinitialises. Nothing had chosen that behaviour, and the containers were already hiding their
content themselves, so the fix changed one comparison per boundary. Measured in all four
implementations: the same inputs and buttons visible on every tab as before, more of them
mounted, no new console output. The cost is rendering every widget in every inactive panel. It
was too small to measure in the build and is the thing to watch in a large form.

**Legacy's `LayoutStyle` is the corpus's `silent` (decided, built).** 13 of its 15 uses toggle
`{ display: "none" }` on a payment method, over sections that hold Quickstream payment iframes.
Legacy never knew those sections were hidden, so it validated them and never cleared them, which
is exactly `silent`. The loader recognises the toggle statically: every object the expression
can produce is `{}` or `{ display: "none" }`. It wraps the node in a third-party `silent`
container built like `SelectChild`. Parity is identical to legacy; translated to `hidden`
instead, `clearHidden` wipes 23 values on one form. The other 2 uses set a border colour while
an accordion is expanded, and already branch on `$platform` to emit CSS keys on web and RN keys
on native. That is theme styling of group state, not something a form carries, so the loader
warns and drops them. There is **no authored style prop** in the contract. An inline style is
platform-specific by construction, and the only `LayoutStyle` in the corpus that was really a
style shows it. The `style` on `ControlSlotProps` (§7) is a different thing: an implementation
passing its own runtime chrome to its own frame, never something a form carries.

**`clearHidden` is a form-wide option**, set on `<Form>` (§10), with `dontClearHidden` on a
control as the only per-control knob. Its *effect* is per-node: each boundary clears the field
it bound, gated by the global and its own opt-out — which is what legacy and the POC already
do (`impl.globals.clearHidden && !def.dontClearHidden`), and in a JSX form is the only thing
that can work. §8 has the reason.

**`defaultValue` is its other half (built).** While a field is not hidden and its value is
`undefined`, the boundary writes the default; `null` counts as a value. Re-evaluated when
presence, value or the default move, so the two form legacy's cycle — hide → cleared → show →
defaulted again — and a section that reappears comes back in its initial state. Boundary
semantics like the validators, so no implementation can drop it, and never applied by a
write-free boundary. README finding 65.

Two things the build pinned down:

- **The scope carries rc-resolvers, not resolved values** — `presence: (rc) => Presence`, not
  `presence: Presence`. A facet driven by form data — `hidden` off a jsonata expression, which
  is what those 599 `Visible` uses are — then reaches the fields that read it as an ordinary
  control write, with no provider component re-rendering at all. Resolved values in a context
  can only be delivered by re-rendering the subtree. Narrowing is function composition.
- **`hidden` is an input to validation, not a wrapper around it.** Hooks are not conditional
  and presence changes after mount, so the boundary registers unconditionally and feeds the
  resolved presence to the validators through a control they read via their own `rc`; a field
  that becomes `hidden` clears its errors by re-running rather than by unregistering.

## 5. Contract props

Two types per kind: what the **author** writes, and what the **implementation** receives after
the boundary has resolved every `FormProp` and consumed what it owns.

```ts
type Validator<T> = (value: T, rc: ReadContext) => string | null | Promise<string | null>;

interface FieldProps<T> {
  field: Control<T>;
  id?: string;                                   // generated if absent
  hidden?: FormProp<boolean>;
  disabled?: FormProp<boolean>;
  readOnly?: FormProp<boolean>;
  dontClearHidden?: boolean;                     // static, like the JSON flag it mirrors
  defaultValue?: FormProp<T>;                    // written while shown and undefined — the other half of clearHidden (finding 65)
  label?: FormProp<ReactNode>;
  required?: FormProp<boolean>;
  requiredMessage?: FormProp<string>;
  validate?: Validator<T> | Record<string, Validator<T>>;
  helpText?: FormProp<ReactNode>;
  helpPlacement?: FormProp<"below" | "labelEnd">;
  errorPlacement?: FormProp<"below" | "tooltip" | undefined>;  // unset: the nearest FieldDefaults'
  errorTone?: FormProp<"error" | "warning" | undefined>;      // unset: the nearest FieldDefaults' rule, else "error"
  helpLabel?: FormProp<ReactNode>;               // the words on the labelEnd button, and its name
  startIcon?: FormProp<ReactNode>;
  endIcon?: FormProp<ReactNode>;
  look?: FormProp<LookName | readonly LookName[] | undefined>;   // every part of the field — §2
  style?: FormProp<PortableStyle | undefined>;                    // the control
  shellStyle?: FormProp<PortableStyle | undefined>;               // the wrapper
}

/** What an implementation sees. Flat and resolved, so `<Shell {...p}>` composes. */
interface FieldRenderProps<T> {
  field: Control<T>;
  id: string;
  label?: ReactNode;
  required: boolean;
  error?: ReactNode;                             // resolved by the boundary (built)
  helpText?: ReactNode;
  helpPlacement?: HelpPlacement;
  errorPlacement?: ErrorPlacement;               // the field's own; the shell resolves the default
  errorTone?: ErrorTone;                         // resolved by the boundary; set only while `error` is
  helpLabel?: ReactNode;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  look?: LookRef;                                // names, resolved; the theme says what they draw
  style?: PortableStyle;
  shellStyle?: PortableStyle;
}
```

`validate`, `requiredMessage`, `hidden`, `disabled`, `readOnly` and `dontClearHidden` are
absent from the render props — the boundary consumed them. A renderer cannot see, and
therefore cannot drop, a validator; the two locks arrive folded into `useFieldState(rc, field)` instead,
already combined with everything inherited.

**The three flags are props because the format has them per control** — `hidden`, `disabled`
and `readonly` are plain booleans on every `ControlDefinition`. An *inherited* lock is a
different thing and stays in the scope (§4), so the boundary holds both and folds them
restriction-only: a prop or an ancestor can add a lock, neither can re-enable a control that
disabled itself.

`error` is resolved by the boundary and handed *to* the implementation (**built**), because the
implementation is what renders the shell; it is also what makes `<Shell {...p}>` line up slot
for slot. Whether an error is shown *at all* — in the build, only once touched — stays boundary
policy; the implementation draws what it is given. **Which** error is boundary policy too: the
first failure of the field's own rules, or an error on the data no rule wrote — never a rule
another boundary over the same control applies (§6, *Validation scopes*; decided, built).
`useFieldState(rc, field).errors` still lists everything on the control, for an implementation
that wants it.

`required` is a flag, never baked into `label`: MUI renders its own asterisk from
`<FormControl required>`.

**Validators may be async (built).** `Validator<T>` returns a message or a promise of one. The
boundary runs each keyed validator in its own tracking window, which closes when the function
returns: reads through `rc` before the first `await` are the dependencies, reads after it are
untracked. A promise publishes on resolve; a run superseded by a newer one is dropped, and the
previous message stays up until the answer lands, so nothing flickers. There is no debounce in
the contract — a validator that is expensive wraps itself. While a promise is outstanding the
field is **pending** in its validation scope and every scope above it (§8), which is what a
gate awaits before it decides.

**A trailing label is still the shell's business (built).** A checkbox's label sits after the
control, and every library attaches it differently: an html `<label>` wrapping the input, MUI's
`FormControlLabel` wrapping both, Mantine a `label` prop on the control, Ant the checkbox's own
*child*. So `FieldShellProps` takes `labelPosition` (§7), where `"after"` also licenses the
shell to **wrap** the control, and each implementation maps it to its own idiom. It has to be
the shell's: in three of the four the trailing label is not a sibling at all, so nothing
rendered *next to* the control — a renderer drawing its own, or a standalone `Label` primitive —
can express it.

```ts
interface GroupProps  { hidden?; disabled?; readOnly?; title?; children: ReactNode;
                        look?; style?; shellStyle?;
                        layout?: FormProp<FlexLayout | undefined> }
// A group's look has the parts its anatomy has — wrapper, title, body (§2). Legacy styled groups
// against all of them (224 / 127 / 39 uses); built, README finding 63.
// `title` is a heading the implementation draws when given (built); a JSON group's `title`
// arrives here unless `groupOptions.hideTitle`, and a control's `hideTitle` empties its `label`.

/** A flex body drawn without CSS (§7, "Layout is a look"). */
interface FlexLayout { direction?; gap?; justify?; align?; wrap? }
// `layout` makes the group's *body* the flex box (decided, built — README finding 74). Absent,
// the body is the implementation's standard one. Legacy's Standard and Flex groups differ in
// exactly this, and in nothing else: one body element, whose class is `standardClassName` or
// `flexClassName`, with the definition's `styleClass` merged onto it (now the look's `control`
// part). The first cut nested a
// `<Stack>` inside the body instead, which put `styleClass` on the wrong element — 21 Flex groups
// in the corpus carry `justify-between` / `items-end` meant for the flex box — gave a theme no
// way to style the two bodies apart, and forced `flexDirection: row` over a responsive
// `flex-col lg:flex-row`. So the group kind is not an enum on `GroupRenderProps` but the layout
// the kind stood for; `GroupRenderProps.layout` hands it over resolved,
// and an implementation with one body shape may ignore it. Legacy's `Contents` kind (no body
// at all) has zero corpus uses and is not carried.

/** The text field's extras (built). */
interface TextFieldExtra {
  placeholder?: FormProp<string>;
  multiline?: FormProp<boolean>;
  inputType?: FormProp<"text" | "email" | "password" | "tel">;
  inputMode?: FormProp<"text" | "numeric" | "decimal" | "tel" | "email" | "url" | "search" | "none">;
  autoComplete?: FormProp<string>;               // a WHATWG autofill token, passed through
}
// `inputMode` and `autoComplete` are contract props, not host input options (decided, built —
// README finding 74), because they are the same on both platforms: HTML's `inputmode` /
// `autocomplete` and React Native's `TextInput.inputMode` / `autoComplete` take the same values.
// In the corpus they are a *ServiceTas* extension of Textfield's render options, labelled
// "Mobile Only" because only its React Native renderer read them — `keyboardType` (14, RN's
// vocabulary) and `autoComplete` (13). So the host translates them, `keyboardType` onto
// `inputMode`; the loader does not know them, since they are not the canonical format.

/** The radio's extras — the select's, plus legacy's per-option content (built). */
interface RadioExtra extends SelectExtra {
  children?: (option: FieldOption, selected: boolean) => ReactNode;  // called for EVERY option;
                                        // gate with <Contents hidden={!selected}>, never `selected && …`
}
// legacy's CheckEntryClasses — the option's wrapper and its two states — are the look's
// `entry` / `selected` / `notSelected` parts.
// `FieldOption.value` is `string | number | boolean` — legacy's is `any`, and its `AllowedOptions`
// expressions build Yes/No radios over Bool fields with no schema options at all (README finding 59).

/** A container needing per-child metadata takes it structured, not as children. */
interface TabsProps  { items: { key: string; title: ReactNode; hidden?: FormProp<boolean | undefined>;
                                children: ReactNode }[];
                       defaultTab?: string;                       // the tab open at first, read once at mount
                       tab?: Control<string | undefined>;         // where the active key lives, read and written
                       look?: …; style?: …;                       // the container (LOOKS.md)
                       tabStyle?: FormProp<PortableStyle | undefined>;    // every tab button
                       panelStyle?: FormProp<PortableStyle | undefined>;  // every panel
                       … }
// The active tab, like a wizard's `page`, can live in a control the app owns: a value already there wins
// over `defaultTab`; left `undefined`, the boundary writes the tab it opened after mount (never during
// render — the right tab is already active in the first one), and set back to `undefined` it opens the
// default again. An unknown or hidden key falls back to the first shown tab, written back. A click, an
// outside write and a refused check revealing a field all go through that control, and every move but
// the opening one touches the tab left. `tabStyle` / `panelStyle` reach the implementation resolved,
// beside `style`.
// Visibility is per-child metadata, so it lives on the item (built). A hidden tab leaves the strip
// and a hidden wizard page the step sequence — Next and Back skip it — while its panel stays
// mounted in the same parent with its presence narrowed to `hidden`: not validating, and cleared
// under `clearHidden`, exactly as under a hidden group. A hidden current tab or page hands over
// in the same render (the first shown tab; the next shown page, else the previous), so an
// implementation never sees a hidden item active. The loader puts a Tabs child's `Visible` on its
// tab through `TranslateArgs.childProps`, which is legacy's `TabsRenderer` filtering.
interface ActionProps {
  actionId: string;
  text?: FormProp<ReactNode>;
  accessibleName?: FormProp<string | undefined>;  // the name read out, when the text alone is ambiguous
  expanded?: FormProp<boolean | undefined>;        // what it shows or hides is showing
  icon?: FormProp<ReactNode>;
  iconPlacement?: FormProp<"before" | "after" | "replace">;
  onClick?: () => void | Promise<void>;
  hidden?: FormProp<boolean>;
  disabled?: FormProp<boolean>;
  disableType?: "none" | "self" | "global";     // what a running async handler locks
  look?: FormProp<ActionLook | readonly ActionLook[] | undefined>;  // an emphasis, and/or the form's own: §2
  style?: FormProp<PortableStyle | undefined>;   // the button
  shellStyle?: FormProp<PortableStyle | undefined>;  // the wrapper it sits in — legacy's layout element (finding 63)
  children?: ReactNode;                          // any variant, not just Group
}
interface ActionRenderProps { /* resolved, plus: */ busy: boolean; onClick: () => void }

/** Per-id appearance, provided by the app rather than the implementation. */
type ActionOverrides = Record<string, ComponentType<ActionRenderProps>>;
```

**No `actionData` (decided, built).** JSON gives a button an id and a payload because it
cannot write a closure; a JSX author's payload *is* the closure. So the payload, the host
resolver that pairs the two, and `runAction`/`disableForm` are all **loader-only** — see *From
JSON* below — and the contract carries only what an author writes by hand: `iconPlacement`,
and `disableType`, because "lock the whole form while this saves" is asked of a button
regardless of where it came from. `"global"` is implemented by a lock counter `<Form>` holds
on the scope, which the root reads as `disabled` for every boundary (built).

**A name apart from the text (built).** A table with a "Delete" on every row needs each
announced for its row ("Delete GML up to 26m") while still showing only "Delete".
`accessibleName` is that name: html, MUI, Ant and Fluent put it on the button as `aria-label`
(on the pressable wrapper for the `group` look, which is the same element), React Native as the
`Pressable`'s `aria-label` — its accessibility label. Absent, the text names the button; with
`iconPlacement: "replace"` the text, which is not drawn, is the `aria-label`, unless
`accessibleName` is given. It is resolved like every `FormProp` and handed to overrides in
`ActionRenderProps`, so a button another renderer draws can carry it too.

**A button that shows or hides something (built).** "Show on map" reveals a map beside it, not
inside it, so it is no `Disclosure`; read as a plain button, nothing says the map is now open.
`expanded` is that state: html, MUI, Ant and Fluent put it on the button as `aria-expanded`, React
Native as `aria-expanded` and `accessibilityState.expanded`. Absent, the button toggles nothing and
no state is drawn. Resolved like every `FormProp` and handed to overrides in `ActionRenderProps`.

**Different buttons for different ids (built).** Three situations hide behind that, and only
the third needs dispatch. An **author** can see the call site, so `style` and ordinary props
settle it. An **implementation** with a house style branches on `actionId` inside its own
button. A **host** that cannot reach the call site — a button the loader produced from JSON, or
one a renderer draws itself — has only the id, and gets an id-keyed override map consulted
before the implementation's default. A map rather than a matcher list, because the id is the
only predicate anyone has needed, and it provides by context so it nests and can be scoped to a
section.

That only works if the ids are **known**, so the framework's own buttons use a documented set —
`add`, `remove`, `edit`, `apply`, `cancel` — never a private string, and a definition may rename
one (`addActionId`) so two grids on a page can be styled apart. Ids name the deed, not the look:
`apply`, never `primaryButton`. Appearance is `style` plus the override map.

**From JSON — actions (built):** `<JsonForm actionHandler>` takes legacy's resolver shape,
`(actionId, actionData) => onClick | undefined` (`ControlRenderOptions.actionHandler`, which
every host already has), and the translator builds `onClick` from it — `actionData` static, or
the `dynamic: ActionData` expression read untracked at click time. Asked at *translate* time,
`undefined` means nobody claims the id and the loader **warns** rather than shipping a button
that does nothing, which is what legacy does silently. `actionStyle` → an emphasis look (`Group` → `group`) listed before the look the control's classes became; `icon` /
`iconPlacement` / `disableType` map one-to-one. Legacy's **Dialog group** is a loader component:
`placement: "trigger"` children render in place, the rest inside `<Dialog>` (§6), and the
translator owns the `open` control and claims `openDialog` / `closeDialog` for its subtree with
the host's handler as fall-through — a `Translator` may `retranslate` its children under its
own options (and a `rebuild`, above) and declare `ownsChildren` so the loader does not build
them twice.

**From JSON:** adornments do not survive translation — `HelpText` → `helpText`, `Icon` →
`startIcon`/`endIcon`, `Tooltip` → `accessibleName` on the display it sits on (§6),
`Accordion` → a wrapper the loader emits, `SetField` → a computed-write registration
(`useControlEffect`). `AdornmentKind`, priority ordering and `wrapAdornments` have
nothing left to be about once the renderer owns the whole field. A host's own adornment
kinds — and its take-over of a built-in one, to read a property the loader does not
(`helpLabel`) — go through `LoaderOptions.adornments`: per type, amend the props before the
control translates or wrap what translated, declining by returning `undefined`, which the
loader then reports as dropped. Custom displays go through `LoaderOptions.displays`, keyed
by `customId` (legacy's `customDisplays`). Icons need no hook: the loader passes every
`IconReference` on by name (`{ family: library, name }`) and the icon sets in scope draw it
(`FormIconsProvider`; nothing by default, since an icon set is the host's and an `<i>` is a DOM
idea React Native cannot draw; `forms-html`'s `legacyWebIcons` gives a web host legacy's classes —
finding 71). A host
render type needs none of these: a `Translator` already gets the props the loader built.
README finding 70. `def.hidden` /
`def.disabled` / `def.readonly` → the three flags, and a `Visible` / `Disabled` dynamic
property → the same prop as a `(rc) => …` — the spelling shifts to `readOnly` to match
`@rx-controls/react`, which the boundary folds with; `def.dontClearHidden` →
`dontClearHidden`; `def.required` → `required`; `def.requiredErrorText` → `requiredMessage`;
`def.validators[]` → the keyed `validate` record, one key per entry so each clears
independently; a `Jsonata` validator is an async validator (above), evaluated with the same
prefix and root as every other expression — the result is the message, `null` is valid;
`renderOptions.type: "DisplayOnly"` → `<DisplayOnlyField>` (§6) with `required` dropped, as
legacy ignores it there; a non-collection `Compound` data control → a chrome-less group over
its children, which is the region a child's `../x` climbs out of; and `def.title` beats the
schema's `displayName` for the label, as legacy resolves it.

## 6. The four boundaries

```ts
/** Generic in the value type, not fixed to the one the boundary was built for. */
type FieldComponent<T, P> = <V extends T>(props: FieldProps<V> & P) => Rendered;

function fieldRenderer<T, P = {}>(impl: ComponentType<FieldRenderProps<T> & P>)
  : FieldComponent<T, P>;
function fieldRenderer<T, P = {}>(builtIn: { key: keyof FormRenderers })
  : FieldComponent<T, P>;

function collectionRenderer<T, P = {}>(impl: ComponentType<CollectionRenderProps<T> & P>)
  : <V extends T>(props: CollectionProps<V> & P) => Rendered;

function groupRenderer<P = {}>(impl: ComponentType<GroupRenderProps & P>, opts?: { scope?: boolean })
  : ComponentType<GroupProps & P>;
// `P` reaches the implementation unresolved, as for the field and collection factories (built —
// the first third-party group needed a `defaultOpen`; README finding 55). A `designAs` option
// was planned here and never built: the built-in substitution went through `inline` on the
// dialog boundary, and a third-party container opts in itself with `open || designMode`.
function actionRenderer(impl);
function displayRenderer(impl);
```

These are the boundary factories (see *What a boundary is*). One kind of component, two
ways of resolving the implementation: **fixed** — a custom renderer, imported directly and
type-safe for free — or **from the registry**, a built-in that `<FormProvider renderers>` can
swap. They differ in what framework work each kind needs:

| boundary | binds data | under `silent` | distinctive work |
|---|---|---|---|
| `fieldRenderer` | yes | rendered; the container hides it | register validators, attach to the nearest scope |
| `collectionRenderer` | yes | rendered; the container hides it | the above, plus resolve elements into per-element scopes |
| `groupRenderer` | no | its implementation, with `hidden: true` | derive the scope context, optional validation scope |
| `actionRenderer` | no | rendered; the container hides it | async/busy, disabler acquisition, handler stubbing in design mode |
| `displayRenderer` | no | rendered; the container hides it | content and presence only |

Under `hidden`, the field, collection, action and display boundaries render nothing (through
`visibility`, which may hold the last frame for an exit); a group still renders its
implementation with `hidden: true`, which hides with CSS (§8).

**A display is a boundary with the data half removed (built), and nothing else had to change.**
With no binding there is no field to validate, nothing to clear when hidden, no locks to fold
and no `state(rc)`; what survives is presence, the look, the `visibility` slot and design
chrome. That the guarantees come apart along exactly that line — and that the remaining half
needed no special casing — is the best evidence so far that the boundary is factored correctly.

One consequence for the loader: prop-building is **field-shaped**, so it has to branch on the
control's *type* rather than hand every translator the same props. A display takes `hidden`,
the look and one thing more:

```ts
interface DisplayProps {
  hidden?: FormProp<boolean>;
  accessibleName?: FormProp<string>;
  look?: FormProp<LookName | readonly LookName[] | undefined>;
  style?: FormProp<PortableStyle | undefined>;
  shellStyle?: FormProp<PortableStyle | undefined>;   // the wrapper it sits in — legacy's layout element (finding 63)
  children?: ReactNode;
}
```

**`accessibleName` is where the legacy `Tooltip` adornment lands (built).** Every real use
of it — three, all in `MastRegistrationsSummary` — is on a `Display` whose `displayData` is a
bare icon, with the tooltip supplying the meaning the glyph does not carry: a `fa-regular
person` / `fa-regular building` pair switched by Jsonata `Visible` expressions, plus one more.
The icon itself is an `IconSpec` — `IconDisplayExtra.icon: FormProp<IconSpec>`, the same shape as
`ActionProps.icon` and a field's `startIcon`/`endIcon`: an icon by name, which the icon sets in
scope draw at the size and colour of the place, or a node the author drew. The implementation places
and names it; the loader passes the format's `IconReference` on by name, drawn by nothing unless a
set is mounted (README finding 71 had legacy's `<i class="{library} fa-{name}">`; a device showed
that cannot be the default, and `legacyWebIcons` is that set for a web host). Names rather than
nodes because React Native inherits no size or colour: a node built by the host cannot follow the
look, a name drawn by the implementation does.
None is on a data field, so nothing is added to `FieldProps`; the loader converts a `Tooltip`
adornment on a display to this prop.

Two things follow from naming it after the a11y concept rather than after the widget. It is
**redundant on a display that already renders text** — a `<p>` has an accessible name, and an
implementation is free to ignore the prop there; it is load-bearing only where the content is
non-textual, which is the icon case and the reason the corpus reached for a tooltip at all.
And **whether it is also visible is the implementation's call**: in the build, html uses
`title` and MUI, Ant and Mantine each wrap the glyph in their own `Tooltip`; a text display
may do nothing. That is what keeps the Mast rendering reproducible without a portal-based
tooltip — and a provider requirement — in the contract. It is also why the prop is a `string` rather than a
`ReactNode`: an accessible name is text, and anything richer is a tooltip renderer's business.

**An icon without a name is decoration (built).** Most icons sit beside words that already say
what they mean — a pin by "Show on map", a tick in a status tag. Drawn as `role="img"` with no
name, each was read out as an unnamed image. Every implementation now draws an icon display
without `accessibleName` hidden from assistive technology (`aria-hidden` on the web and on React
Native), and keeps `role="img"` for the ones that have a name.

All of them also resolve `FormProp`s, apply presence, resolve the look, and wrap design-mode
chrome.

**The locks fold in one place, and are republished (built).** The boundary ORs its own
`disabled` / `readOnly` props with the scope's and with `@rx-controls/react`'s `FormEditState`
— the same cascading lock the binding layer (`useFormControlProps`, `ControlInput`) already
honours — and then publishes the merged pair back down as a `FormEditProvider`. So a renderer
built on that binding layer obeys exactly the lock a built-in does, without knowing the scope
exists: one mechanism, two audiences. Because what is published is the *merged absolute value*
rather than a delta, this needs no change to `@rx-controls/react` — its provider replacing
rather than merging stops mattering.

**Every wrapper a boundary adds is unconditional (built) — unless it lands in the DOM.** The
provider above is rendered whether or not it has anything to do. A wrapper added only when
needed is a **remount**: the element at that position changes the instant a lock toggles, React
discards the implementation, and the input loses focus, selection and animation state mid-edit.
The rule: **in a form library, a wrapper whose presence depends on state that changes while the
form is used must not be conditional.** The hidden group in §8 is the same rule.

The design-mode chrome is the deliberate exception, because it is an *element*: it used to sit at
`display: contents` when off, but a `display: contents` box is still a child of the body, and the
utilities that style children through their parent (`space-y-*`, `divide-y`, in the ServiceTas
corpus) land on it and do nothing. It now renders only in design mode, and design mode does not
toggle under a form someone is filling in. The same goes for the other elements an
implementation might add between a body and its children — the fade wrapper (gone under
`transitions={false}`) and a collapsing region's inner element (only under `hideWith:
"collapse"`): the elements a class layout sees should be the boundaries' own.

**The produced component has to stay generic in the value type (built).** A boundary is built
for one concrete `T`, but a schema legitimately yields `string`, `string | undefined` or
`string | null` for the same widget, and `Control<string>` is not a
`Control<string | undefined | null>`. Fixed to one `T`, every schema has to spell out the
widget's exact union instead.

**Renderer-specific props reach the implementation as the author wrote them (built).** The
boundary resolves the contract props it knows by name and spreads everything else through
untouched; the implementation resolves each renderer-specific `FormProp` with `getProp` in its
own window — the same rule §1 states for every other prop, with no exception. The boundary
cannot do it: it has no way to tell `(rc) => T` from a callback such as `(index) => void`, and
a callback resolved by the boundary is invoked with an `rc` during render. There is therefore
no `Resolved<P>` in the contract — an implementation's props type is
`FieldRenderProps<T> & P` for the `P` the author sees. The cost, measured in the build, is a
`getProp` per renderer-specific read (seven per implementation) and a tracking window in
implementations that had none — the displays.

**Where validators publish from is not a free choice (built).** Errors are published from a
commit effect, as `@rx-controls/react`'s own `useValidator` does, while `useReactive`
subscribes during *render*. Swapping one implementation for another under a live form
therefore trips React's "state update on a component that hasn't mounted yet": the outgoing
tree's cleanup clears its errors in the same commit in which the incoming tree has rendered
but not yet mounted. Nothing an end user does reaches it — only a registry swap — but it is
the seam to watch if error publication ever moves off the commit effect.

### Validation scopes

A group can be invalid because its descendants are, and the data tree cannot express that —
non-data groups, per-control validators, per-node gating, array-level errors. React cannot walk
its own children, so it works in reverse: **a field's boundary attaches its verdict to the
nearest ancestor scope from context**, and a scope-bearing group attaches its scope to *its*
parent. Scopes nest, validity bubbles, and it all still happens under `silent` because the
boundary runs even when nothing renders.

**A scope judges the rules written inside it, and a field shows its own (decided, built).** A
field boundary owns a **verdict** — a control of its own. Each of its validators publishes
twice: onto the data control, so `valid` on the data still means "the data is valid" and a
core-only submit (`form.validate(); form.touched = true; if (form.valid) …`) keeps working;
and onto the verdict, which is what the boundary registers with its scope. So a wizard page is
not invalid, and a tab's marker does not light, because a rule written on *another* tab fails
for a field it also shows — the POC's Detail page read invalid for exactly that, from a
`required` on the Details tab (README finding 76). The field **displays** the same judgement:
`FieldRenderProps.error` is the first failure of its own rules, never another boundary's, so a
field without `required` does not show "Please enter a value" because a field elsewhere
requires the value. **A divergence from legacy**, which showed every error on the data control.

Errors **no rule wrote** — a server rejection set by hand, `wc.setError(email, "server", …)` —
are about the value, so they count in every scope, and show on every field, that binds it.
Mechanically: each mounted boundary claims the keys it publishes on the control's meta
(reference-counted, since two boundaries may share an author key), and copies any unclaimed
key into its verdict while it is validating — a hidden field's server error blocks nothing the
user cannot see. An error key alone could not have said who wrote a rule: the framework's
`required@<boundary id>` does, but author keys and the loader's `jsonata` do not, and parity
needs `jsonata` to stay exactly that.

**The scopes are a tree an author can walk (decided, built).** `<Form>` owns the root, and
every container that makes a scope attaches it under the one it sits in, as a child as well
as a member — from its effect, so a render that never commits leaves nothing behind:

```ts
type ValidationScopeKind = "form" | "section" | "tabs" | "tab" | "wizard" | "page" | "dialog";

interface ValidationScope {
  readonly kind: ValidationScopeKind;
  readonly key?: string;                 // item key, or the container's `validationKey`
  readonly parent?: ValidationScope;
  readonly root: ValidationScope;        // the form's
  children(rc): ValidationScope[];
  child(rc, key): ValidationScope | undefined;
  find(rc, key): ValidationScope | undefined;   // first descendant, depth-first
  isValid(rc): boolean;                  // optimistic while pending
  showingErrors(rc): boolean;            // a touched field inside shows an error — what markers report
  pending(rc): boolean;
  settled(): Promise<void>;
  touchAll(): void;
  check(options?: { focus?: boolean }): Promise<boolean>;  // settle → touch + focus the first in error if invalid → valid?
}
function useValidation(): ValidationScope;      // the nearest, from inside; throws outside a <Form>
function useFormValidation(validationKey?: string): ValidationScope;  // the owner's: <Form validation={…}>
```

**Two hooks, for the two directions (decided, built).** `useValidation()` reads context, so it
serves components *inside* the form and cannot serve the one that renders it — which is where a
Save button usually lives. A ref would reach that component for an event handler, but `current`
is null on the first render and setting it re-renders nothing, so it could not render
"checking…" or a disabled Save. So the component that renders the `<Form>` owns the root and
hands it in — `const v = useFormValidation(); <Form validation={v}>` — the same pattern as
`WizardProps.page`. The handle exists from the first render and reads reactively like any
scope; a `<Form>` given none makes its own; its parent is the owner's context, the context the
form renders in, so a nested form still attaches under the outer (README finding 77).

A tab strip and a wizard make a scope of their own with their tabs or pages under it, keyed by
item key; `Form`, `Tabs`, `Wizard`, `Dialog` and a `{ scope: true }` group take a
`validationKey`. So "is the Who page still checking?" is
`useValidation().root.find(rc, "signup")?.child(rc, "who")?.pending(rc)`, from anywhere in the
form, and **a submit is the root's `check()`** — which answers the question the first skeleton left
open, whether authors get a "validate this form" call. The core-only submit is still correct
for a form with synchronous validators only; `check()` is what waits for an asynchronous one
and what sees a field bound outside the root control. Registration (`register`,
`beginPending`, `attach`) is the framework's half and is not on the public surface. Built into
the POC as an author would write it — a live tree panel with a "Check form" button, and a
status line reading the wizard page from the root (README findings 75 and 76).

`{ scope: true }` is opt-in — only containers that get asked "is my content invalid" need one
(a tab header, a step marker). A collection needs none: array elements are already children of
the array control, so element validity bubbles natively. That is the one case where the data tree
really is enough.

**A group implementation must keep its children mounted (built, and unenforceable).** A
collapsed disclosure is `rendered`, not `hidden`: it keeps validating and clears nothing, which
is what lets its header badge mean anything. The children of a group *are* the boundaries, so an
implementation that renders `{open && children}` unregisters every validator beneath it and
clears nothing — the `<Activity>` state (§4) by another route, and no guard can tell that
unmount from a legitimate one. For a field the contract makes the equivalent mistake impossible
(validators register above the boundary); for a group it is a rule, the same class as "a tabs
implementation may not lazily mount panels". The third-party `Collapsible` in the POC is the
worked example; README finding 55.

**Built (built).** A field's boundary attaches its verdict to the nearest
scope; a scope attaches itself to *its* parent, so validity reaches every enclosing scope and
nesting is just another member. `{ scope: true }` is a boundary option, not a renderer one —
`<Contents>` and `<Section>` in the build are the same implementation with and without it, and
the implementation sees the result as `invalid` in its render props. A scope also reports
**pending** — an async validator under it has not answered — and `settled()` resolves once none
is. `isValid` stays optimistic while pending, so a step marker does not flash invalid on every
keystroke; anything that has to *decide* awaits `settled()` first.

**Error keys are per boundary, not per validator name (built).** Errors live on the control;
validators live on the boundary; and one control is routinely bound by two boundaries — the
field a modal shows *is* the field, a select and a radio over one status, a branch that
requires what another region shows. Each boundary runs its own `required` and publishes a
verdict, and under a shared key the last writer wins on a timing nothing controls — which
is exactly what the first cut did, and it silently lost a `required` to a `required: false`
sibling. Legacy scoped the key to the node (`uniqueId + "default"`); the framework's key is
now `required@<boundary id>`, so a boundary clears only what it set. Author keys stay as
written, and `fieldState.errors` is a set so two boundaries agreeing read as one error.
README finding 58. The same rule holds per validator: legacy keyed every Jsonata validator
on a control under one `jsonata`, so a control with two loses whichever answered first —
three controls in the corpus do, and parity found it (README finding 69). The loader keys
them `jsonata`, `jsonata1`, … and `date` the same way.

The scope **is** a real `Control` — which is what makes validity an ordinary tracked read,
`touchAll` a `setTouched` cascade, and nesting just another member — built on core's
`createDerivedGroup`: a group whose value is composed from its children and **never written
back down**, with `detachFields` as the counterpart to `attachFields`. Derived is load-bearing,
not a nicety: a scope always holds both a control and a descendant of it (a collection
registers its array, its rows register fields inside it), so a group that synced values
downward would write a stale copy of that datum back into the child. See
`CONTROL-SEMANTICS.md` § O.

**A stateful container offers two homes for its state, and the author picks (built).** A tab
strip keeps its active key in component state, which is right. A wizard's page index usually
must not: it wants to survive a remount, a deep link, or save-and-resume. So `WizardProps` takes
an optional `page?: Control<number>` — bound, the index lives in the data and shows up in the
payload; omitted, it is component state. A container that only offers the second is unusable for
half its cases, and one that only offers the first pollutes the schema for the other half.

**A marker reports what is showing, not what is invalid (decided, built).** A tab's dot, a
wizard step, a section's or a dialog trigger's badge all read `showingErrors(rc)`: a touched
field inside has an error. Reading `isValid` instead — the first build — marked an untouched
first page red on load, and made a marker disagree with the page under it (one field touched
and fine, another untouched and empty: the step red, nothing red on the page). So a container
is **touched when the user leaves it**, the way a field is on blur: switching tab, moving page
(by click, Back, Next, or the bound index moving) and a dialog closing — however it closes —
`touchAll()` what was left. That is core's own `setTouched` cascade applied at the container,
and it keeps the two in step: a marked tab shows its errors when you return to it. Not while
the region is read-only, disabled, or in design mode, where there is nothing to fix. Legacy had
no marker at all — `DefaultWizardRenderer` styled steps active / completed only, and computed a
`valid` it never drew — so this is v2's, not a parity item. The third-party `Collapsible`
follows the same rule for collapsing, with `useValidation()` from inside its implementation.

**Gating is what a validation scope is actually for.** The wizard's Next is the page's
`check()`: it refuses while the page's scope reports invalid, and a refusal `touchAll()`s that
page so the errors it already had become visible. It first awaits the page's `settled()`, so an
async validator that has not answered cannot let it through — and because `next()` returns that promise, the `<Action>`
drawing it shows busy for the wait with no wizard code involved. That needs two methods beyond
`isValid` (`touchAll`, `settled`), and it only works because an unreached
page is `silent` — validating without rendering, so Next from a page refuses on what a later
field there requires even before the user has seen it (the marker waits for a touch, above). Everything else the wizard needed already existed: presence,
the scope, actions, structured `items`. The two buttons it draws use the documented ids `next`
and `back`, so a host restyles them the same way as any other.

**A container that needs per-child metadata cannot take `children`.** A tab strip needs titles,
and `children: ReactNode` is opaque — React cannot inspect it. So tabs take `items` (§5), which
is what the surveyed libraries do too: Ant an `items` array, Mantine and Base UI compound
components with context, MUI the caller pairing a `Tab` with a panel. The generic group boundary
stays for containers that need nothing but a box.

That is the structural parent link this design needed from core — validity, touched and
dirty aggregated *without* value flow — and `createDerivedGroup` is it. Closed.

**The portal container is a tab strip with one panel (built).** `<Dialog open onClose title>`
narrows its content to `silent` while closed — a required field inside a never-opened dialog
reports its error, and a trigger outside can read the dialog's scope — and hands the
implementation the content already scoped and **always mounted**: native `<dialog>` driven by
`showModal()`/`close()` from an effect, MUI `keepMounted`, Ant `forceRender`, Mantine
`keepMounted` with `keepMountedMode="display-none"` (its default is `activity`; §4's rule again).
In design mode the boundary passes `inline: true` and the implementation renders the content in
place with no portal — the `Dialog → Contents` substitution, done above the renderer. The one
cost: switching `inline` moves the content between a portal and an in-place parent, which
remounts it; tolerable for an authoring-mode switch, and the reason design mode is not a
mid-edit toggle.

**From JSON:** the design-mode substitution is not per-implementation — `Dialog → Contents`,
`Tabs → all stacked`, `Wizard → all pages` holds for every implementation, so it is a framework
constant that an implementation may extend.

**A read-only field is a field boundary over a read-only widget (built).** Legacy's
`DisplayOnly` render type is 372 uses across 52 corpus forms — the single largest thing the
loader did not translate. It binds data, so it is a `fieldRenderer`, not a `displayRenderer`:
`hidden` clears it, it attaches to the validation scope, it sits in the shell with a label and
help text. What differs is the widget.

```ts
interface DisplayOnlyExtra {
  options?: FormProp<FieldOption[]>;        // value → name, per element for an array
  emptyText?: FormProp<ReactNode>;          // when the value is empty
  sampleText?: FormProp<ReactNode>;         // in design mode, when the value is empty
  format?: (value: unknown) => string;      // one non-option value as text; default String(v)
  noSelection?: boolean;                    // legacy's flag: not selectable
}
const DisplayOnlyField = fieldRenderer<unknown, DisplayOnlyExtra>({ key: "displayOnly" });
```

Type-aware formatting — a `Date` as `toLocaleDateString()`, a `Bool` as Yes/No — is the
loader's, built from the schema into `format`, because the schema is loader-only (§3); a JSX
author passes a `format` or takes `String(v)`. `sampleText` is the one place design mode
enters a widget's data path: a designer's stand-in for a value that is not there, chosen by
the controller (`useDisplayValue`) so every implementation agrees. `required` is dropped by
the loader, as legacy ignored it on a display-only control.

**It is write-free, and that is a deliberate divergence from legacy (decided).** A display-only
control usually shows a value some other field owns — a summary on a later page, a status the
server set. Legacy's `clearHidden` and `defaultValue` cycles had no display-only exception, so
hiding the summary under a `clearHidden` host wiped the value it summarised; 76 of the
corpus's 375 DisplayOnly controls are hidden by an expression. In v2 the boundary is built with
`{ writes: false }` — a property of the boundary, not a prop a caller can forget — and never
writes the data it binds, whatever the form says. The other display-only rules stay legacy's:
`required` is ignored, and `hideDisplayOnly` (auto-hide when empty with no `emptyText`) and the
`Display` dynamic property as `overrideText` are still to build.

## 7. Structural primitives

Resolved from the active implementation, which is what lets a third-party renderer reuse
MUI's chrome without importing MUI.

```ts
function useFieldShell(): ComponentType<FieldShellProps>;   // label + required + help + error
function useInputFrame(): ComponentType<InputFrameProps>;   // the editable surface, start/end slots
```

A widget that draws its own surface — stars, a map, a signature pad — uses the shell and skips
the frame.

**Dispatched or composed — not "primitive versus renderer" (built).** Everything an
implementation provides lives in one registry (§9) and is resolved by a hook. What differs is
who looks it up, and what they get:

- **Dispatched** — a boundary picks it on the author's behalf (`textfield`, `tabs`, `action`).
  It arrives with everything the framework guarantees: validators, presence, the lock cascade,
  `clearHidden`, design-mode stubbing.
- **Composed** — another renderer draws it (`fieldShell`, `inputFrame`). It gets **appearance
  and nothing else**.

So the test for adding a registry entry is simply: **does anything other than this component
need to draw it?** The shell and frame pass, because a third-party widget needs the chrome;
`visibility` passes, because every boundary needs it; `action` passes because every renderer
that draws a button dispatches to it. `Text`, `Pressable` and `View` fail — nothing composes
them, and goal 4 scopes portability to the built-in set.

**Buttons are never composed (built, then corrected).** A collection's Add, a modal's Apply, a
wizard's Next are all `<Action>`s — the same boundary an author writes. The build first gave
those renderers a `useAction(id)` returning the implementation's button as chrome, and removed
it: every call site repeated the id and filled in `busy={false}` by hand, and every such button
wanted what the boundary provides — busy state on Apply, the design-mode stub on Add and
Remove, the lock on Next, and the per-id override map, which the boundary consults anyway.

### Survey: eight UI libraries

Shapes below are not invented. Eight libraries, picked to span composition styles rather than
popularity, scanned for the same four questions. This is the evidence the prop shapes are
derived from, and it is what a third implementation would otherwise have had to discover
([FORMS-V2-GOALS.md](./FORMS-V2-GOALS.md) — *a third implementation is the only real test*).

| | shell | frame | how the control gets in | border on |
|---|---|---|---|---|
| **MUI** | `FormControl` + `InputLabel` + `FormHelperText`, state via context | `OutlinedInput`, `startAdornment`/`endAdornment` | renders its own input; `inputComponent` swaps it | the frame |
| **Mantine** | `Input.Wrapper` (label/description/error, `inputWrapperOrder`) — wired by **`id` only, no context** | `Input`, `leftSection`/`rightSection` (absolute + input padding) | polymorphic `component="button" \| "select"` + children | the frame |
| **Chakra v3** | `Field.Root` + `.Label` + `.RequiredIndicator` + `.HelperText` + `.ErrorText`, context | `InputGroup` `startElement`/`endElement`; `InputAddon` for outside | children | the input |
| **Base UI** | `Field.Root` + `.Label` + `.Description` + `.Error`, context + data-attrs | — | **`render={(props, state) => …}`** on every part | — |
| **shadcn** | `Field` + `FieldLabel` + `FieldDescription` + `FieldError`, `data-invalid` | `InputGroup` + `InputGroupAddon align=…` | children | the group |
| **Ant** | `Form.Item` (label/help/validateStatus/extra/tooltip) — **clones `value`/`onChange` into its single child** | `Input` `prefix`/`suffix` (inside) vs `addonBefore`/`addonAfter` (outside) | renders its own input | both, separately |
| **Bootstrap** | none — markup convention (`.form-label`, `.invalid-feedback`) | `.input-group` + `.input-group-text` | children | **`.form-control`**; addons are siblings |
| **RN Paper** | none — the label lives *inside* `TextInput`; `HelperText` is a sibling | `TextInput` `left`/`right` | renders its own; v6 moves to `startAccessory`/`endAccessory` **render fns** | the frame |

Six things it settles:

1. **Both primitives are real.** Every library has a shell, seven of eight have a frame.
   Neither is our invention, which is the strongest available evidence for the "earns its
   place" test above.
2. **There are two slot kinds, and only one is a slot.** *Inside the border* (MUI adornment,
   Mantine section, Chakra `startElement`, Ant `prefix`, shadcn addon, Paper `left`) versus
   *outside* (Bootstrap `.input-group-text`, Chakra `InputAddon`, Ant `addonBefore`). Ant
   ships both and names them apart; Bootstrap has only the second, MUI only the first.
   `start`/`end` are defined as **inside**, and an outside addon is `<Row>` + the frame — it
   genuinely is two adjacent boxes, which the layout box already expresses.
3. **The control slot is a render prop, not children.** Four of the eight frames render their
   own input and cannot host an arbitrary child at all. The two newest designs in the set
   arrived at the same answer from opposite ends: Base UI puts `render(props, state)` on every
   part, and Paper v6 migrates `left`/`right` from elements to render functions receiving
   `{ style, error, disabled, multiline }`. The frame hands the control what it must spread —
   class, ref, focus handlers — and the control decides what to draw.
4. **Frame state is not field state.** Base UI's field state is
   `{ disabled, touched, dirty, valid, filled, focused }`; §3's `FieldState` has no `focused`
   or `filled`, deliberately — that type is form semantics. But MUI's floating label,
   Mantine's and Paper's all need both, and a widget hosting its own focus has no other way to
   report it upward. They live in the frame's render-prop state, which is what Base UI and
   Paper v6 both do. The build settled the half that was left open there — `filled` is *told*
   to the frame, not derived by it; see below.
5. **The label is a sibling everywhere except MUI**, where `OutlinedInput` needs the label
   text a second time to cut the notch in its own border. One outlier does not bend the
   contract: a shell and a frame always come from the same implementation, so `forms-mui`
   passes the label frame-ward through a **private context** of its own. The contract only has
   to guarantee they compose in the same tree.
6. **An implementation builds its own built-ins on its own primitives.** `forms-mui`'s
   textfield is `MuiFieldShell` + `MuiInputFrame`, not `<TextField>` — even though MUI
   documents `TextField` as exactly that composition. Otherwise built-ins take one visual path
   and third parties take another, and the drift lands entirely on the renderers the
   primitives exist to serve. Same rule for `forms-html`, or its frame rots.

### The shapes

```ts
interface FieldShellProps {
  id: string;
  label?: ReactNode;
  labelAs?: "label" | "legend";           // an option group is fieldset/legend, not label/for
  labelPosition?: "before" | "after";     // "after" may wrap the control — see §5
  surface?: "frame" | "custom";           // an InputFrame inside, or the widget's own surface?
  orientation?: "vertical" | "horizontal";
  required?: boolean;
  disabled?: boolean;                     // MUI greys its own label and helper text from this
  helpText?: ReactNode;
  error?: ReactNode;                      // resolved by the boundary, never by the impl
  children: ReactNode;
  look?: LookRef;                         // the shell resolves its own parts: wrapper, label, label text
  style?: PortableStyle;                  // the wrapper, after the look
}

interface InputFrameProps {
  id: string;
  describedBy?: string;
  render: (p: ControlSlotProps, s: FrameState) => ReactNode;
  start?: ReactNode | ((s: FrameState) => ReactNode);
  end?: ReactNode | ((s: FrameState) => ReactNode);
  invalid?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  multiline?: boolean;                    // alignment; Paper v6 passes exactly this
  filled?: boolean;                       // the frame never sees a value, so it is told
  look?: LookRef;                         // the frame resolves its own part: the control
  style?: PortableStyle;                  // the frame, after the look
}

interface ControlSlotProps {
  id: string;
  ref: Ref<any>;
  className?: string;
  style?: CSSProperties;                  // Ant's chrome is runtime tokens, not class names
  onFocus?: FocusEventHandler;
  onBlur?: FocusEventHandler;
  disabled?: boolean;
  readOnly?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

interface FrameState {
  focused: boolean; filled: boolean;
  invalid: boolean; disabled: boolean; readOnly: boolean; multiline: boolean;
}
```

`labelAs` and `orientation` are on the shell because Chakra and shadcn each ship a separate
fieldset/legend part and an `orientation` prop, and the POC's `RadioRenderer` already needs the
first.

**A default `orientation` is resolved before the shell is called (built).** `<FieldDefaults
orientation="horizontal">` sets it for a region; `useFieldShell()` hands a widget the
implementation's shell wrapped to fill in `orientation`, so every implementation — and any widget of
an app's own — follows it with nothing to do. Which widgets follow it is the widget's to say
(`FieldShellProps.besideLabel`), derived when unset from props every widget already sends: a
`legend` (a radio group, a check list, a collection) and a trailing label (a checkbox) stay above,
anything else goes beside — so an app never lists widget ids, and a new widget is right by default.
Precedence: the widget's own `orientation` (a checkbox's `labelPosition="before"`), the field's
`orientation`, the provider's per-widget `widgets`, the provider's `orientation` where the widget
can take it, then the implementation's `vertical`. Providers nest. Outside any provider
`useFieldShell()` returns the shell itself, so an app without one renders exactly as before. It
replaced an app-side `fieldShell` override keyed on widget names.

**`errorPlacement` rides the same path (built).** `"below"` (the default) or `"tooltip"`: the
error in a tooltip on the control, shown while it is hovered or focused, so a table of fields keeps
one row height. It is a region default first — `<FieldDefaults errorPlacement="tooltip">` around a
table, the field's own `errorPlacement` over it, inner providers over outer — resolved in the same
`useFieldShell()` wrapper as `orientation`, so a widget only forwards `p.errorPlacement` to its
shell, as it does `helpPlacement`. Like `labelEnd` help, the placement changes what is seen and
nothing that is read: the error is still rendered under `fieldErrorId`, visually hidden, so the
control's `aria-describedby` and `aria-invalid` are the same either way, and the tooltip is extra —
out of the accessibility tree (`inaccessible` under Fluent; MUI kept from naming its anchor) and
never a live region. The help still gives way to an error. The anchor around the control stays
while the placement is `tooltip`, error or not: wrapping only while there was an error remounted
the control as one came and went (the conformance case pins the node). Every web implementation
opens its tooltip from one shared trigger (`useTooltipTrigger`, hover and focus of any kind), not
its library's listeners — MUI's shows only on `:focus-visible`. React Native has no hover, so it
draws the error below and declares the platform limit `noTooltips`.

**`errorTone`: a shown error as an error or a warning (built, Fluent first).** The app decides,
never the library: a server sets errors of two severities with `wc.setError(control, key, msg)` —
red, one field is wrong; yellow, a rule across several fields — and only the app knows which keys
are warnings. So the tone is supplied, in two ways: a field's own `errorTone` (a `FormProp`, for a
one-off), or a rule on `FieldDefaults`, `errorTone: (control, rc) => ErrorTone | undefined`, for a
whole form or table ("a warning when every error on the control is under my warning key"). The
field's wins; with neither, `"error"`, exactly as before. The library knows nothing about keys.
Unlike `errorPlacement` it is resolved in the **field boundary**, not the shell wrapper, since the
rule needs the control and the boundary's `rc` — reading `rc.getErrors(control)` subscribes, so the
tone follows the errors. The rule is asked only while an error shows, and `FieldRenderProps.errorTone`
is unset whenever `error` is. A widget forwards it to its shell and frame (`FieldShellProps`,
`InputFrameProps`, `FrameState`) and looks see it in `LookState`. A warning is still a validation
message: `invalid` / `aria-invalid` hold for both tones, the description is the same, `check()`
refuses either. forms-fluent draws a warning as Fluent's own `validationState="warning"` (its
icon), in Fluent's yellow palette rather than its warning tokens — those are dark orange, too close
to an error's red to tell apart in a table — the icon and message in `colorPaletteYellowForeground2`
(Fluent leaves the message neutral), the `Input` / `Textarea` / `Select` border in
`colorPaletteYellowBorder2` (Fluent's invalid rule restated in that colour and
merged after it, since Fluent derives its red border from `aria-invalid`, which the warning keeps),
and the tooltip placement in the warning background. html, MUI, Ant and native still draw it as an
error (a `TODO(errorTone)` on each shell).

A select was the fourth widget shape put through this machinery and needed nothing added to it:
the html one reuses the shell and puts a `<select>` in the frame's control slot, MUI's draws its
own outlined input and takes the label a second time for the notch — directly from props, since
here the widget *is* the control — and Ant's and Mantine's draw their own surface under
`surface: "custom"`.

**Six of those props exist for exactly one reason each (built):**

1. **`filled`** — MUI's shrink-and-notch and Mantine's sizing both need it, no frame in the
   survey ever sees a value, and the caller always knows, so the frame is *told*. `forms-mui`
   then feeds `InputBase` a placeholder value purely to drive that state: private, contained,
   and the honest price of family 2.
2. **`id` / `describedBy` on the frame** — `ControlSlotProps` already carried both, which
   only works if the frame is told them. MUI's `OutlinedInput` takes `id` and passes it down itself.
   The ids `describedBy` names are **the shell's to render** (`fieldErrorId` / `fieldHelpId`,
   decided after the HVAMS trial): `forms-antd`'s `Form.Item` rendered its message under ids of
   its own, so every Ant control's `aria-describedby` named an element that did not exist — the
   error visible and silent to assistive technology. The convention was only in `describedBy`'s
   body, so no implementation could know to honour it; it is now on `FieldShellProps`, and the
   conformance suite reads every widget's description through the accessibility tree.
3. **`disabled` on the shell** — MUI's `FormControl` greys its own label and helper text from
   it, and nothing else tells it.
4. **`surface`** — MUI has two label components, `InputLabel` (floats over a framed input) and
   `FormLabel` (sits above a radio group), and cannot tell from its children which it needs.
   This is a *different axis* from `labelAs`: a stars widget wants a `legend` and a static
   label; a textfield wants a `label` and a floating one. Defaults to `"custom"`, so a
   third-party widget that never thinks about it gets the harmless half.
5. **`style` on the slot** — the slot had `className` only, which assumes an implementation's
   chrome exists as class names (the author's styling is a look, but the slot hands the control
   the frame's own). Ant's is `theme.useToken()`, computed per render, so its
   frame has nothing to put in a class. MUI is fine (emotion generates one), as is the HTML
   default.
6. **`labelPosition`** — see §5. Ant is the one library whose checkbox wants the label as its
   own child, and a sibling `<label htmlFor>` comes out visually identical anyway, because the
   label is only text at the body font; the shell maps `disabled` to `colorTextDisabled` by
   hand to recover the greying Ant applies through its own wrapper.

**The control slot must reach the frame as a stable component identity.** MUI takes
`inputComponent`, Mantine takes `component`; both want a *component type*, and an inline one
changes identity every render, so the input unmounts and remounts on every keystroke and focus
is lost. Both implementations pass a module-level bridge and send the render function through
as data beside it. Nothing in the contract changes — it is a constraint on implementing the
render prop in family 2, and it is invisible until someone types in the box.

**A reactive read inside the render prop is lost.** The callback runs in the *frame's* render
pass, after the calling implementation has already reconciled, so a read through the caller's
`rc` subscribes to nothing and silently never updates — the same shape as the bug the compat
package shipped in `RenderArrayElements`. Capture before the call, read nothing inside it;
`FrameState` is handed in for precisely this reason.

**What survey point 6 costs, priced.** "An implementation builds its own built-ins on its own
primitives" is right — otherwise built-ins and third parties take different visual paths — but
Ant is where the bill lands. Its `Input` renders its own `<input>` and hosts no arbitrary
child, so an Ant frame that honours the render prop *cannot be* `<Input>`: it restates the
affix wrapper from theme tokens and gives up `allowClear`, `count`, `Space.Compact`, size
context and addons. Family 1 and family 3 pay nothing. Worth knowing before promising an
implementation for a given library.

**The eight collapse to three families**, which is the practical output: *children-hosting /
class-driven* (Bootstrap, shadcn, Chakra), *self-rendering / prop-configured* (MUI, Ant, Paper,
Mantine), and *headless + render props* (Base UI) — the third being the generalisation of the
other two. So the primitives are modelled on Base UI's shape and validated against **MUI** (the
hardest of family 2 — the notch) and **Bootstrap** (the hardest of family 1 — the border is on
the input, so its frame degrades to addons outside the border, which `FORMS-V2-GOALS.md` already
sanctions as normal). One representative per family is enough to *read*; a fourth library's
published API adds nothing.

**Building** against a second and third member of family 2 was not redundant, though. Ant
produced the sharpest finding in the section (its frame cannot be `<Input>`) and Mantine the
one that is invisible on paper (the control slot has to arrive as a stable component type).
Reading one library per family, building more than one per family.

### The HTML default

A move, not a rename. Today the border and every state variant sit **on the `<input>`**
(`defaultTheme.ts`'s single `INPUT` string, with `aria-invalid:` / `disabled:` / `read-only:`
variants) so a host setting `inputClass: "form-control"` owns the whole look. With a frame:
border, padding and background migrate to the box; the input keeps typography and sizing; the
state variants become data attributes on the box, since `aria-invalid` is now on an element
inside it; the focus ring moves to the frame via `has-[:focus-visible]`, or focus outlines the
input while the border outlines the box. `inputClass` splits into `inputFrame` + `inputClass`.

Paid once, and it is what puts `startIcon` **inside** the border — which legacy's `controlStart`
could never do, being a flat sibling of the input in `DefaultLayout`.

The box renders unconditionally, even with no slots. Two code paths means two appearances that
drift.

**Themed (built), and the move is the theme's to make.** Every class the html implementation
emits is a slot of an `HtmlTheme`, provided through nesting context — `forms-html` API, not
contract (README finding 72). The ServiceTas theme, the worked example, keeps the border on the
`<input>` because Bootstrap 3's `.form-control` carries `:focus` / `:disabled`, which a `<div>`
frame cannot; `frame.classNameOn: "input"` then sends the look's `control` classes there too, where
legacy put `styleClass`. So the split above is the default, and a host that has not made the move
says so in one slot rather than forking the renderer.

**Two themes, and no stylesheet (decided, built).** `forms-html` ships no CSS. Its
`defaultHtmlTheme` is **hook classes only** — one stable `rxf-`-prefixed name per element and
state, a CSS contract a host may target and a form never needs. `tailwindHtmlTheme` is the hooks
plus Tailwind utilities, which the host's own Tailwind build generates once the package is in
its scan; legacy's `defaultTailwindTheme` classes where legacy had real ones, the standard
palette where it leaned on host CSS. It is written for **Tailwind 3.4 and 4 alike** (both adopters
are on 3.4), and assumes **no preflight** (ServiceTas runs without it), so each slot resets what
preflight would. A host theme that replaces a slot owns it outright, hook included. Behaviour
hangs on neither theme: everything works with no CSS at all, which is why the two places it did
not became theme *data* rather than classes — `contents.hideWith: "attribute" | "class" | "collapse"` (the
`hidden` attribute by default; a class, which may fade the wrapper; or the animated collapse, the
one mode with an extra element) and a
`visibility.fade` slot for `FadeVisibility`'s wrapper. ServiceTas's theme is an overlay on
`tailwindHtmlTheme`, identical in markup to the complete theme it replaced (README finding 79).
One caveat belongs to hosts: Tailwind 4's utilities live in cascade layers, so unlayered global
CSS — a UI library's reset — beats them, and a v4 host puts such a reset in a layer.

**Layout is a look (decided; was "layout is classes").** There is no layout primitive and no
layout group kind. A grid, a flex row, a responsive `flex-col lg:flex-row` — all of it is the
`control` part of a group's look (the body), and `shell` for how the group sits in its parent's
layout. The corpus already does it that way: its responsive layouts are Tailwind classes on
Standard groups, not `Flex` or `Grid` groups. On html a look's body is those classes; on a
device and under MUI, Ant and Fluent it is the portable flex properties, and a breakpoint is a
function of `LookState.width` — written once, the same in all five (LOOKS, "One look table, five
implementations"). Per-breakpoint columns are therefore ordinary look state, which no typed prop
could express without re-inventing it. A look that needs `grid` or a selector stays in an html
class look; those are not in the portable subset, but on the web they need not be: MUI, Ant and
Fluent draw html's looks for every name their own lack (LOOKS, "html's looks on every web
implementation"), so a web app's layout is written once.

What makes that work is that **a body's children are the boundaries' own elements**: no design
chrome outside design mode, no fade wrapper under `transitions={false}`, no inner element unless
the theme collapses (§9). Then CSS grid's auto-placement is legacy `GridRenderer`'s
filter-then-chunk: a hidden child produces no box and takes no cell.

The one thing a class look cannot do is reach where no stylesheet is scanned. `layout` on a group
(§5) is a typed flex body drawn without CSS, for exactly that — the JSON loader's `Flex` groups
and its collection rows. It overlaps the portable flex properties and probably folds into them
(LOOKS, "Not built, and open"). A `Stack` primitive used to sit beside it;
it was `<Contents layout>` without the scope and is gone.

## 8. Collections

A collection is a `fieldRenderer` that happens to take a render prop for its rows — not a
component of its own kind.

```ts
interface CollectionProps<T> extends FieldProps<T[]> {
  children: (item: Control<T>, index: number, actions: ArrayActions) => ReactNode;
  empty?: ReactNode;
  /** The JSX spelling of a `Length` validator; the boundary registers it and derives the bounds. */
  minLength?: number;
  maxLength?: number;
}

/** One element as the implementation sees it — enough to put chrome *on* the row. */
interface CollectionElement<T> {
  key: number;             // the element control's uniqueId
  index: number;
  field: Control<T>;       // the element's control
  node: ReactNode;         // the author's row, rendered in its own scope
}

/** What the implementation gets. The hard parts are already done. */
interface CollectionRenderProps<T> extends FieldRenderProps<T[]> {
  elements: CollectionElement<T>[];
  actions: ArrayActions;   // add / remove / move / edit, the boundary's locks folded in
  empty?: ReactNode;
}
```

The boundary renders the rows rather than handing the implementation controls to iterate,
because the three things that must not be got wrong are not obvious — but it hands them over
**structured** (built): a third-party collection that draws per-row chrome (a card's Edit, a
grid's remove column) has to know each row's index and field, and an opaque `ReactNode[]`
carried neither.

**Staged edit is an array action, and the boundary gates it (built).** `ArrayActions` carries
`canEdit` and `edit(index)` beside add / remove / move. The boundary builds its actions with its
own scope, so under a lock every `can*` is false — an author's row buttons get them as the
callback's third argument, an implementation's from `actions`, and neither can start a session
in a locked region. `edit` stages a draft through the external-edit controller (cached on the
array control, so the sibling that hosts the dialog shares the session) and stamps it with the
boundary's token; an effect on the boundary cancels a session carrying its token when the
boundary locks or hides. That is what closes the dialog if the lock arrives mid-edit, and what
leaves alone a session begun from a *different* boundary over the same array. It has to be the
boundary's render that judges this, not a core `effect` over the scope's resolvers: a lock that
arrives as a React prop is delivered by rebuilding the scope object, which an effect holding
the old one never sees (build finding 19).

- subscribe to the array's **structure** only, so adding an element re-renders the list while
  editing one re-renders one field;
- give each element **its own tracking scope** — a callback run inline in the caller's render
  subscribes to nothing, which is a bug the compat package shipped;
- key by the element control's `uniqueId`, never the index, so insert / remove / reorder do
  not land one row's state on another.

A null array is treated as empty and never materialised to `[]`, which would leave the field
and every ancestor permanently dirty.

Mutation is not the renderer's job: `arrayActions(rc, update, field, bounds)` yields
add/remove/move plus `canAdd`/`canRemove` from the `minLength`/`maxLength` bounds, so the
buttons can live outside the list and a read-only list costs nothing. It takes an `rc` and returns values, so it is not spelled
`use…` — the same rule as `getProp` in §1.

### Hiding a region

**Hiding a region is a chrome-less group with a `hidden` prop — `<Contents hidden={…}>` — whose
children stay mounted and each clear their own binding (built).** The mounted requirement is
§4's — `silent` needs live effects — and `hidden` inherits it. What it buys `hidden` is the
**trigger**: the clear is a `useEffect` on a presence transition, never an unmount cleanup,
which fires for StrictMode, HMR, a re-keyed parent and a route change — none of which mean
"drop this value". Each boundary clears its own binding because in JSX children bind wherever
they like, so nothing else knows what to clear; the JSON form tree runs parallel to the data
tree, which is why "clear the subtree" *looked* like one operation there. Mounted is also what
an exit transition needs (§9's `visibility` slot). Because the wrapper is a boundary rather than
a special case, it gets the scope and design mode for free.

**A hidden group hides with CSS, in one unchanging structure (built).** The group implementation
receives `hidden: boolean` in its render props and applies it as `display: none` on the element
it was already rendering. Two things force this. Changing the element at that position — bare
`{children}` when hidden, chrome when shown — **remounts the whole subtree**. And the children
include **plain JSX** — a button, a paragraph, anything that is not a boundary — which nothing
suppresses, because self-suppression is a thing only a boundary knows how to do; a hidden
region would otherwise leak its own "Add" button, operating on data nobody can see. For
arbitrary non-form JSX, `{cond && …}` still works — it just gets no animation and no scope
narrowing, which is the right trade for a paragraph of text.

**A repeated region is a collection boundary — `<Elements>`, the array analogue of
`<Contents>` (built).** It binds the array, so a `Length` validator has somewhere to register,
`clearHidden` reaches the array and not only its elements' fields, and `hidden`, the locks,
design mode and the array-level error message all apply. In the build `Length 1–3` publishes
*At least 1 required* on the array itself, and hiding the region clears the array.

**From JSON:** a collection control resolves one child per element; that must produce the same
per-element boundaries rather than a second mechanism.

## 9. The two registries

```ts
/** Closed and exhaustive. An implementation supplies every key or an explicit stub. */
interface FormRenderers {
  textfield: ComponentType<…>; number: …; date: …; select: …; checkbox: …; radio: …;
  displayOnly: ComponentType<DisplayOnlyRenderProps>;
  contents: …; elements: …;
  tabs: …; accordion: …; dialog: …; wizard: …;
  action: …; text: …; html: …; icon: …;
  fieldShell: ComponentType<FieldShellProps>;
  inputFrame: ComponentType<InputFrameProps>;
  visibility: ComponentType<{ visible: boolean; children: ReactNode }>;
  root?: ComponentType<{ children: ReactNode }>;  // the implementation's own provider
}

/** Open. Consumed by the loader only. */
interface Translator {
  match: (def: ControlDefinition, schema?: SchemaField) => boolean;
  options?: SchemaField[];                        // renderOptions — scripting + editor panel
  /** `props` are author-facing and already built — a translator never binds. */
  render: (a: { def: ControlDefinition; props: FieldProps<unknown>;
                children: ReactNode[] }) => ReactNode;
}
```

|  | keyed by | provided by | consumed by |
|---|---|---|---|
| `FormRenderers` | a built-in kind, an internal literal | `forms-html` / `forms-mui` / `forms-native` | boundaries |
| translators | a JSON render-type string | apps and extensions | the loader |

Neither key appears in user code. A JSON `renderType: "Textfield"` goes translator →
`<TextField>` → `FormRenderers` → `<input>`: the loader lands on the JSX surface and dispatch
happens below it.

`root` is the build's (**built**): Mantine *requires* `MantineProvider`, Ant wants
`ConfigProvider`, MUI wants `CssBaseline`. An implementation is not just a bag of components,
and an app should not have to learn which library needs what — `<FormProvider renderers>`
mounts it.

`visibility` **owns the mount lifetime** of whatever a boundary would render, and it is a
registry slot because a hard `visible ? children : null` cannot animate an exit — the subtree
has to stay mounted while it leaves. The POC already works this way (`DefaultVisibility` is
the no-op; `@rx-controls/forms-motion` swaps in `<AnimatePresence>`-backed fade and slide
versions). It is also why a boundary keeps its children mounted while hidden: something that
unmounts them has nothing to hand this slot.

`visible` is `presence !== "hidden"`, **not** `presence === "rendered"`. A `silent` widget stays
mounted, and its container is what takes it off screen (§4). So this slot animates exactly one
transition, into and out of `hidden`, and a tab switch never goes through it.

For a **field** the semantics do not linger with the pixels — a boundary whose presence has
gone `hidden` has already stopped validating and cleared its field, and the `visibility`
component is only still drawing its last frames. That is what keeps `Presence` at three states
rather than needing a fourth for "on screen but not validating".

For a **region** the group hides itself (§8) rather than going through this slot, since it has
to keep its children mounted and its structure unchanged — and it animates anyway. Built and
measured: the collapsing region fires `transitionstart`/`transitionend` on
`grid-template-rows` and `opacity` over 220ms, and for the whole of that the field inside is
still on screen, because *its* `visibility` component is holding its last frame.

The two exits compose, and that is why `Presence` needs no fourth cell. "Renders but does not
validate" is precisely what the `visibility` slot already does, for the length of one
transition, without anyone having to name it as a state. A non-animating `visibility` — the
default — drops its children at once and the region collapses over an empty box, which is the
right answer there: nothing was animating to begin with.

**Turning transitions off for a region.** The slot is the app's choice, but whether a given
region *wants* exits is the author's: a grid of label/value pairs should close up the moment a
pair hides, not hold it for a fade. `transitions={false}` on a group (or on `<Form>`) is a scope
facet, inherited like `inline`: boundaries below it skip the `visibility` slot and mount or
unmount at once, and a group below it is handed `transitions: false` and must hide on the spot
(html's `Contents` uses the `hidden` attribute plus `display: none`, overriding a theme's
collapse). It is a facet rather than a nested `FormProvider` with a different slot because that
would make the form name an implementation, and remount the implementation's `root` mid-page.

It is also what makes **layout by looks** work on html. A grid or flex body is the look's `control`
classes on the group; with transitions off, each child is one element (no transition
wrapper) and a hidden child produces no box, so CSS grid's auto-placement is exactly legacy
`GridRenderer`'s filter-then-chunk — a hidden pair takes no cells, and responsive column counts
are ordinary breakpoint classes (or, portably, a function of `LookState.width`). The group's own hide follows the scope *it* sits in, so a
region can fade out while its children appear and disappear at once.

`options` is declared once and pays twice — it is what makes a custom render option
*scriptable*, and the designer edits it off the same declaration. An extension shipping its own
editor panel would be additional work, not a substitute.

**Unsupported render type:** render a visible placeholder naming it — the loader's
`onUnsupported`, whose default is exactly that — and report it in the loader's returned
`warnings` (§10). A platform with no implementation for a key fails the same visible way.

## 10. Starting a form

```tsx
function PersonForm({ data, view }: { data: Control<Person>; view: boolean }) {
  const f = data.fields;
  return (
    <Form clearHidden readOnly={view}>
      <div className="flex flex-col gap-4">
        <TextField field={f.firstName} label="First name" />
        <Contents hidden={(rc) => !rc.getValue(f.hasPets)}>
          <Elements field={f.pets} minLength={1}>
            {(pet) => <TextField field={pet.fields.name} required />}
          </Elements>
        </Contents>
      </div>
    </Form>
  );
}
```

`<Form>` is the per-form root, and it carries what is genuinely per-form rather than per-app:
`clearHidden`, `schemaInterface`, `onUnsupported`. It also makes the scope **root** explicit,
so locking a whole form is `<Form readOnly>` rather than a separate provider — which leaves
`FormEditProvider` with exactly one job, the republication in §6.

It exists because `clearHidden` is per-form, not per-app — an edit form and a search form over
the same schema disagree about it — so it needs a per-form home.

**Submission is the form's (decided after the HVAMS trial).** `<Form onSubmit>` is the form's
`check()` then the handler; an `<Action submit>` runs it, reusing the action's busy and lock
handling since a submission is a promise. A `<Form>` without `onSubmit` submits through the
enclosing one. Enter is the platform's business, through an optional `form` registry slot: html,
MUI and Ant draw a `<form>` (`display: contents`, `noValidate`, never submitting natively) and the
submit action as its `type="submit"` default button, so the browser's implicit submission presses
it. Only the outermost submitting form draws the element, since an html `<form>` cannot nest. A
submit event with a submitter is a stray `<button>` with no `type` — which defaults to submit — and
is only stopped; html's inline `<dialog>`, the one dialog left inside the `<form>`, keeps Enter in
its fields from pressing the form's button behind the modal. A platform with no form element
submits through the action alone.

`<FormProvider renderers={…}>` still sits at the app root and is about implementation, not
about any one form. Root validity needs no scope — the root data control already aggregates.

**From JSON (built):** `<JsonForm controls={…} schema={…} data={…}/>` translates a
`ControlDefinition[]` into exactly the JSX above — the same boundaries, the same scope, the
same registry. Its output composes with hand-written form source in one tree: in the build the
JSON form is a third tab beside two hand-written ones, bound to the same data control, and
nothing below the loader can tell which is which.

**What it could not carry is returned, not logged (built).** `translateForm` yields
`{ tree, warnings }`; `<JsonForm renderWarnings>` is one thing a host may do with the list, and
logging it, asserting on it in a fixture or failing a build over a corpus are the others. The
gaps worth reporting are mostly not unknown control types — those already render a visible
placeholder. They are features on a control that translated *fine*: an adornment nobody
claimed, a dynamic property nobody reads, a `renderOptions` that silently fell back to the
default widget, a validator that is not enforced, a jsonata expression that does not compile.
Each renders something plausible and drops what the JSON asked for. Whether such a control
should render at all is decision 2 in the goals doc; the list is what makes the question
answerable.

**Translation allocates, and that is the loader's defining hazard.** Every scripted prop costs
a control and a subscription, where a hand-written form allocates nothing per render. Building
them during render worked until the component remounted, at which point the build ran 84,000
jsonata evaluations without a single warning. So results are cached on the data control's meta,
keyed by the expression — allocation is once per (control, expression) however many times the
tree remounts. Memoising the translated tree is not enough on its own, because remounting
defeats a memo.

---

## Still open

- **Base UI** (family 3, the shape the primitives are modelled on) has not been built against.
- **Looks** (§2): the open list is in [`FORMS-V2-LOOKS.md`](./FORMS-V2-LOOKS.md) — whether `look` goes in the
  C# schema and the canonical `forms-schema` types (it depends on how ServiceTas's forms move to
  looks, which is undecided),
  state beyond `width` and `invalid` reaching a field look in MUI, Ant and Fluent, native checked
  against the real ServiceTas app, whether `layout` folds into the portable flex properties, and
  placement across html's visibility wrappers.

Every boundary kind has now been written from outside the package — `Stars` (field), `PetCards`
(collection), `FancyAdd` (action, through the override map, which receives the same
`ActionRenderProps` as the registry slot) and `Collapsible` (group). Two small residues, neither
asked for yet: `FancyAdd` reads only `disabled`, `onClick` and `text`, so `busy`, `icon` and
`style` from outside are unexercised; and `GroupRenderProps` carries `invalid` but not
`pending`, so a group header cannot show "checking…" for an async validator beneath it. That
second one is **deliberately absent (decided)**: nothing in the corpus or the build asks for it,
and adding it later is not breaking — it is an optional render prop an implementation may
ignore, over a count the validation scope already keeps (§6, *Validation scopes*).

The §7 primitives themselves are no longer paper: the build made them four times over,
and both shapes flagged there as most likely to move were the right two — the MUI shell→frame
private channel held exactly as predicted, and `filled` turned out to need telling. The group
trial added one thing to them: a group needs no primitive of its own, because the
implementation's `contents` slot is its shell (README finding 55) — with the caveat that the
POC's four implementations share one `Contents`, so that reuse is proved as plumbing, not yet
as per-library chrome.
