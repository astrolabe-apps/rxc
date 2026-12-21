# Forms v2 changelog

The eight Forms v2 packages — `@rx-controls/forms-schema`, `forms-react`, `forms-json`,
`forms-html`, `forms-mui`, `forms-antd`, `forms-fluent` and `forms-native` — are released together,
at one version, on the npm `alpha` dist-tag (`npm install @rx-controls/forms-react@alpha`). Move
them together too: one alpha of every package you use.

They are alphas: a release may rename, reshape or remove part of the contract, with no deprecation
period. Each release says so under **What you change**. To upgrade across several alphas, work
through each release's list from yours upward. A release with nothing there needs nothing.

`@rx-controls/forms-scenarios` is versioned on its own and is not covered here.

## Unreleased

### What you change

- A custom action implementation or `ActionOverrides` entry (`ActionRenderProps`) receives
  `expanded?: boolean`: put it on the pressable element as its expanded state (`aria-expanded` on
  the web, `accessibilityState.expanded` on React Native). Absent, the button toggles nothing.

### Added

- `Action` (forms-react): `expanded`, for a button that shows or hides something it does not
  contain — "Show on map" / "Hide map". A `FormProp`, so it follows the data. Every implementation
  draws it as the button's expanded state.

### Fixed

- An `IconDisplay` without an `accessibleName` is decoration: every implementation hides it from
  assistive technology (`aria-hidden`) rather than drawing it as an unnamed `role="img"`. Give an
  icon that carries meaning on its own an `accessibleName`.
- A `Disclosure` is a level in the outline, as a titled group is: a heading inside its content is
  one level below a heading in its title ("Your vessels" h2, each vessel's name h3), where both were
  at the same level. A heading claiming its group's title (`heading="group"`) inside the content
  claims nothing outside it.
- MUI's disclosure no longer wraps its toggle in MUI's fixed `h3`: as in every other
  implementation, the toggle is a heading only when its title holds one.
- React Native: a `TextDisplay` shrinks in a row (`flexShrink: 1` on its wrapper and its words), as
  on the web and as an action's text already did, so a long title beside a tag wraps rather than
  pushing the tag off the row. A look or `style` that says `flexShrink: 0` still wins.
- React Native: a dialog's content is spaced by a new theme slot, `dialog.content` (default
  `{ gap: 16 }`, as a group's `body`), on its scroll's content. Its parts sat flush, the words
  against the buttons under them. A theme that spaced them itself can set `dialog.content: {}`.
- React Native: a later `padding` or `margin` wins over an earlier, more specific one, as in CSS. React
  Native lets the more specific win whatever the order, so a look's `padding: 0` lost to the base
  button's `paddingHorizontal: 16` / `paddingVertical: 8`. A shorthand now clears what it covers
  from the style layered before it (`padding` covers the axes and sides, `paddingHorizontal` the
  left / right / start / end); within one piece, the specific value still wins.

## 0.1.0-alpha.22

### What you change

- A custom action implementation or `ActionOverrides` entry (`ActionRenderProps`) receives
  `accessibleName?: string`: put it on the pressable element as its accessible name (`aria-label`
  on the web, `aria-label` / `accessibilityLabel` on React Native). Absent, the text names it.

### Added

- `Action` (forms-react): `accessibleName`, the button's name for assistive technology where the
  visible text alone is ambiguous — "Delete GML up to 26m" on one of many rows that each show
  "Delete". A `FormProp`, so it can follow the data. Every implementation draws it as the button's
  accessible name (for the `group` look, the pressable wrapper's); with `iconPlacement: "replace"`
  it is the name in place of the text.

### Fixed

- html's action with `iconPlacement: "replace"` had no accessible name: the text it no longer drew
  is now its `aria-label`, as MUI, Ant and Fluent already did. Those three now take the text's words
  (a `RichText` gives its words) rather than `String(text)`.

## 0.1.0-alpha.21

### What you change

- A custom dialog implementation (`DialogRenderProps`) receives `closeAction: boolean`: draw your own
  Close action only when it is `true`, and draw `title` as a level-2 heading that names the dialog.

### Added

- `Dialog` (forms-react): `closeAction`, `false` for a dialog whose content brings its own way out
  ("Yes, go ahead" / "No, stay"), so the implementation draws no Close of its own: html's and the
  others' footer button, Ant's corner close and native's theme `closeIcon`. Escape, the back button
  and the backdrop still dismiss it through `onClose`. Defaults to `true`, so nothing changes for a
  dialog that leaves it out.

### Fixed

- A dialog's title is a heading that names the dialog under every implementation. html drew it as a
  `<strong>` and named the `<dialog>` by nothing, Ant drew it as a `div`, and native's heading had no
  level; MUI and Fluent already drew an `<h2>`. html's Tailwind theme resets the `<h2>`'s margin and
  size, so it looks as it did.

## 0.1.0-alpha.20

### Added

- `Tabs` (forms-react): `defaultTab`, the key of the tab open at first, and `tab`, a
  `Control<string | undefined>` where the active tab's key lives — read it for the current tab,
  write it to switch. A value already in `tab` wins over `defaultTab`; left `undefined`, the boundary
  fills it in after mount, and the default is active from the first render. Switching by a write
  touches the tab left, as a click does; opening touches nothing. `TabsRenderProps` is unchanged
  here: the boundary still hands over `activeKey` and `setActive`.
- `Tabs` styling: `tabStyle` (every tab button) and `panelStyle` (every panel), handed to the
  implementation resolved as `TabsRenderProps.tabStyle` / `panelStyle`. Two new look parts, `list` (the
  row of tabs) and `panel`, on `HtmlLook` and `NativeLook`; a tab strip's look also reaches `entry` /
  `selected` / `notSelected` (each tab, by whether it is active) and `text` (its words). MUI, Ant and
  Fluent gain a `tabs` looks table (`MuiTabsLook`, `AntTabsLook`, `FluentTabsLook`: `container`,
  `list`, `tab`, `selected`, `panel`), with html's looks for a name it lacks. An inactive panel stays
  hidden whatever its style says, a hidden tab stays off the strip, and an invalid tab keeps its
  error colour. `hideInactive` in `@rx-controls/forms-html/shared` is the panel rule for a library
  implementation.
- `Length` is exported from `@rx-controls/forms-react`: the length a `PortableStyle` takes (a
  number in logical units, or a `"N%"` string). Every `PortableStyle` property is documented in
  the API reference, as are the parts of `HtmlLook`, `NativeLook` and `LegacyClassSlots`.

### Fixed

- A tab strip's `look` and `style` now reach its container under every implementation: MUI and native
  ignored both, Ant and Fluent ignored `look`.
- Fluent: an invalid tab's words are drawn in the danger colour. The colour was set on the `Tab`
  button, and Fluent colours the words on its content, so it never showed.
- `hideLabel` on `Elements` (and any collection): the boundary now hands it to the implementation,
  and html, MUI, Ant, Fluent and native pass it to the shell, so the legend names the group without
  being drawn. It was accepted and dropped, the label drawn regardless.

## 0.1.0-alpha.19

### What you change

- A widget of your own that draws its shell or frame by hand (props listed one by one) forwards
  `errorTone={p.errorTone}` to both, beside `error`, if it should draw warnings. Without it the
  error is drawn as an error, as before.

### Added

- `errorTone` (forms-react): a shown error reads as an `"error"` (the default) or a `"warning"`
  (`ErrorTone`). The app decides: a field's own `errorTone` (a `FormProp`), or a rule over a region,
  `<FieldDefaults errorTone={(control, rc) => …}>` — e.g. a warning when every error on the control
  is under the app's warning key. The field's wins; with neither, `"error"`, so nothing changes for
  an app that supplies none. Resolved in the field boundary, asked only while an error shows, and
  handed over as `FieldRenderProps.errorTone`, `FieldShellProps.errorTone`,
  `InputFrameProps.errorTone`, `FrameState.errorTone` and `LookState.errorTone`. `invalid`,
  `aria-invalid` and the description are unchanged for a warning; `check()` still refuses it. New
  types `ErrorTone`, `ErrorToneRule`.
- forms-fluent draws a warning in yellow: `Field`'s `validationState="warning"` (Fluent's warning
  icon), the icon and message in `colorPaletteYellowForeground2`, the `Input` / `Textarea` /
  `Select` border in `colorPaletteYellowBorder2`, and under `errorPlacement="tooltip"` a yellow
  tooltip. Fluent's yellow palette, not its warning tokens: those are dark orange, too close to an
  error's red to tell apart. html, MUI, Ant and native still draw it as an error for now.
- Storybook: Field / Error Tones — a table with a host's `warning` rule beside each cell's own, in
  both error placements, and a field's own `errorTone`.

## 0.1.0-alpha.18

### Fixed

- forms-fluent: a dialog that has closed no longer takes focus from the rest of the page. Fluent
  keeps its focus trap (tabster's modalizer) on a closed dialog that stays mounted, and the
  dialog stays mounted for `silent`. Once a dialog had been open, clicking any field outside it
  lost focus at once, and focus went to the body. A programmatic `focus()` still worked, so the
  fault looked intermittent. A Fluent dialog is now `non-modal` while closed. Its backdrop is
  requested explicitly so it still fades out.

## 0.1.0-alpha.17

### Fixed

- forms-fluent: a field's control shrinks to a narrow container again. The wrappers the shell puts
  between Fluent's `Field` (a grid) and the control — the `errorPlacement="tooltip"` anchor, the
  row of a multi-line field's or a select's icons, a checkbox's trailing-label row — were grid
  items at `min-width: auto`, held at the control's intrinsic width (a text input's ~20
  characters) and running past a narrow column even with `minWidth: 0` on the control. They now
  carry `min-width: 0`.

## 0.1.0-alpha.16

### What you change

- A widget of your own that draws its shell by hand (`useFieldShell()`, props listed one by one)
  forwards `errorPlacement={p.errorPlacement}` to it, as it does `helpPlacement` — otherwise a
  field's own `errorPlacement` never reaches the shell. A `FieldDefaults` region default reaches it
  either way. A widget that spreads its props onto the shell needs nothing.
- forms-html: a theme of your own that is a full `HtmlTheme` (not a `PartialHtmlTheme` through
  `HtmlThemeProvider`) adds the two new shell slots, `errorTooltip` and `renderErrorTooltip`.

### Added

- `errorPlacement` (forms-react): `"below"` (the default) or `"tooltip"` — a field's error in a
  tooltip on its control, shown while it is hovered or focused and only while there is an error,
  so a table of fields keeps one row height. The control keeps its invalid frame and is still
  described by the error (rendered visually hidden under its id); the tooltip is not announced a
  second time and is not a live region. On a field (and a collection), and as a region default:
  `<FieldDefaults errorPlacement="tooltip">` around a table opts every field in it in once, a
  field's own winning and providers nesting. `ErrorPlacement`, `FieldShellProps.errorPlacement`.
- Every implementation draws it: html an anchor and a positioned tooltip, styled by the new theme
  slots `shell.errorTooltip` (`anchor`, `className`; red in `tailwindHtmlTheme`, works with no CSS
  in `defaultHtmlTheme`) or replaced whole by `shell.renderErrorTooltip`; MUI its `Tooltip` in the
  error colour; Ant its `Tooltip` in `colorError`; Fluent its `Tooltip` in the danger colours.
  forms-native has no hover and draws the error below (a declared platform limit).
- forms-html/shared: `errorTooltip()` and `useTooltipTrigger()`, for an implementation's shell.

## 0.1.0-alpha.15

### Fixed

- forms-fluent: a field with `helpPlacement="labelEnd"` lost Fluent `Field`'s label styles. Its
  `InfoLabel` replaced the classes `Field` gives its label (`fui-Field__label` and the orientation
  styles) with the look's, so beside its control it sat off-centre and hard against it. It now
  keeps both and lines up exactly as a plain label, in either orientation. An app that patched
  this with CSS (`.fui-Field > .fui-InfoLabel { align-self: center; margin-right: … }`) can drop
  the rule.

## 0.1.0-alpha.14

### Added

- `FieldDefaults` (forms-react): the default orientation — label beside the control or above it —
  for every field below it, under every implementation. `<FieldDefaults orientation="horizontal">`
  puts the label beside a text field, a select, a display-only value or a widget of your own; a
  checkbox, a radio group, a check list and a collection keep theirs where they were. `widgets`
  sets one per widget (`{ select: "vertical", radio: "horizontal" }`), over that. Providers nest,
  so a dialog or a section switches back with one of its own. An app that wrapped `fieldShell` to
  fill in `orientation` by widget name can drop the wrapper for this.
- `orientation` on a field: its own, over any `FieldDefaults` (not on a collection or a feed).
- `FieldShellProps.besideLabel`: a widget's say in whether it follows a `FieldDefaults`
  orientation. Unset, it follows unless its label is a `legend` or trails the control — a
  third-party widget needs nothing. `canLabelBeside` and `resolveFieldOrientation` expose the rule.

### Fixed

- forms-mui: a framed field (a text field, a select) drawn `horizontal` overlapped its floating
  label with a shrunken frame. Beside its control the label is a static one and the frame takes the
  rest of the row; help and error sit on their own line under it.

## 0.1.0-alpha.13

### Added

- `rows` on `TextField`: a multi-line field's height in lines of text, ignored when not
  `multiline`. The web implementations (html, MUI, Ant, Fluent) draw the textarea that many rows
  high, 3 when unset as before; forms-native passes it to `TextInput.rows`, and an unset one still
  grows with its content.

## 0.1.0-alpha.12

### What you change

- **forms-html, forms-native: a whole theme names `shell.renderHelp`.** Only a theme written out in
  full (an `HtmlTheme` or `NativeTheme`, not a partial one over a base) needs it: `renderHelp: null`
  keeps the default button.

### Added

- `shell.renderHelp` in the html and native themes: `labelEnd` help drawn by a component of the
  theme's — a popover or a tooltip, as ServiceTas's legacy renderers drew it — in place of the
  button that reveals it in place. It gets the help, the field's `helpLabel`, the trigger's
  accessible name and the theme's icon drawn (`HelpRenderProps`). The shell keeps the help under the
  field's help id, hidden, so the control is still described by it.

## 0.1.0-alpha.11

### What you change

- **forms-html (and MUI, Ant, Fluent): a numeric font size is px.** `fontSize`, `letterSpacing` and
  `lineHeight` in a `style`, `shellStyle` or portable look part were `rem` of a 16px root (`24` →
  `1.5rem`). They are now `px` like every other length (`24` → `24px`; `lineHeight` written out,
  since React reads a bare one as a multiplier). Nothing changes on a 16px root. On any other root
  the text is now the size written: on Bootstrap 3's 10px root it was 62% of it. Text no longer
  follows the browser's default font size setting (page zoom still scales it).
- **forms-html (and MUI, Ant, Fluent): `gap` alone no longer makes an element a flex column.** A
  style with only `gap` / `rowGap` / `columnGap` among the flex properties is left as the element
  is — a gap on a grid or on a class look's row works, and on a block does nothing. To stack with a
  gap as on React Native, write `flexDirection: "column"` beside it. Any other flex property
  (`flexDirection`, `justifyContent`, `alignItems`, `alignContent`, `flexWrap`) still makes it a
  `display: flex` column unless it says otherwise.
- **forms-html: the Tailwind theme's collapse keys on `data-collapsed`, not `data-hidden`.** A theme
  of your own with `hideWith: "collapse"` that styles the collapse on `[data-hidden]` changes it to
  `[data-collapsed]`. `data-hidden` still marks a hidden region, but it is set the moment it hides,
  and a reveal now needs a frame drawn collapsed first.

### Added

- `mergeCss` on `@rx-controls/forms-html/shared` (implementations): styles laid over each other,
  where the flex-column default `portableCss` fills in gives way to a `display` or direction set
  beneath it.

### Fixed

- An author's flex property (`justifyContent`, `alignItems` …) no longer covers a group `layout`'s
  row, or a look's, with a column.
- A collapsed region (`hideWith: "collapse"`) leaves the layout once its animation has run, so its
  padding, its border and its parent's `gap` go with it.

## 0.1.0-alpha.10

### What you change

Nothing.

### Added

- MUI, Ant and Fluent draw html's looks — the html theme's in scope, the form's beneath — for every
  name their own looks lack, on every kind of boundary. A name a library's own looks hold is drawn
  as that look alone, never stacked over html's: an app that defined the same name in both now gets
  only the library's.
- `InputFrameProps.widget` and `HtmlTheme.frameFor`: the input frame per widget, beside `shellFor`.

### Fixed

- forms-antd: a busy action keeps its text as its accessible name (it was "loading Submit"), with
  `aria-busy`.

Earlier alphas are not recorded here.
