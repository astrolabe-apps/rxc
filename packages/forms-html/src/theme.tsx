import {
  createContext,
  isValidElement,
  useContext,
  useMemo,
  type ComponentType,
  type ReactNode,
} from "react";
import {
  isIconRef,
  useFormLooks,
  type IconSpec,
  type LookState,
  type PortableStyle,
  type Tone,
} from "@rx-controls/forms-react";

/**
 * What {@link HtmlTheme}'s `shell.renderHelp` receives: a field's
 * `labelEnd` help, and what the default button would have drawn.
 *
 * @group Theming
 */
export interface HelpRenderProps {
  /** The help: the field's `helpText`. */
  help: ReactNode;
  /** The words the field gives its trigger (`helpLabel`), if any. */
  label?: ReactNode;
  /** The trigger's accessible name: "Help: ‹label›", or the field's `helpLabel`. */
  name: string;
  /** The theme's `helpButton.icon`, drawn. */
  icon: ReactNode;
}

/**
 * What {@link HtmlTheme}'s `shell.renderErrorTooltip` receives: a field's
 * error, for a tooltip on its control (`errorPlacement: "tooltip"`).
 *
 * @group Theming
 */
export interface ErrorTooltipRenderProps {
  /** The error. */
  error: ReactNode;
  /** The control: the tooltip's anchor, drawn inside the component. */
  children: ReactNode;
}

/**
 * Every class the HTML implementation emits, one slot per element.
 *
 * This is `forms-html`'s API, not the contract's: other implementations never
 * read it, and a third-party widget gets chrome through the contract's
 * `useFieldShell` / `useInputFrame`, never through these strings.
 *
 * The type is the **resolved** theme: every slot is filled, so the
 * implementation reads a slot with no fallback. A host supplies a
 * {@link PartialHtmlTheme} through {@link HtmlThemeProvider}.
 *
 * A slot is the implementation's *own* class for its element. An author's
 * class props still merge onto it, or replace it with `{ replace }`, so a
 * theme and a form definition compose rather than compete.
 *
 * **Behaviour never hangs on a theme class.** Hiding, collapsing and the like
 * work with every slot set to `""`; a theme only styles.
 *
 * **An app's element selectors outrank a slot's class.** A slot is one class
 * on the element, so an app-wide rule on the element type wins against it —
 * `input[type=radio]` in a global stylesheet, and outright under Tailwind's
 * `important: "#app"`, which makes that rule `#app input[type=radio]`
 * (1,1,1) against the theme's `#app .w-[13px]` (1,1,0). Where an app styles
 * native controls globally, mark the slot's utilities important (`!w-[13px]`)
 * or give the theme a wrapper class to scope them under.
 *
 * **A look is added beside the base slot, not merged over it.** A named
 * look's classes (`looks`) land on the same element as the base slot's, and
 * two utilities of one kind on one element — a base `text-[18px]` and a
 * look's `text-[40px]` — resolve by stylesheet order, not by which one is the
 * look's. So shape the base around what the looks change:
 *
 * - **Text: put the body look on the wrapper.** Give `displayShell.display`
 *   the base typography (size, weight, line height) and keep `text.className`
 *   to what no look sets (`m-0`). The text element inherits the body look,
 *   and a look on the element itself wins by inheritance, whatever the
 *   stylesheet order.
 * - **Headings: the level's class is on the element too.** A heading look
 *   (`pageTitle`) and `text.heading.levels[n]` share the element, so the
 *   wrapper doesn't help. Keep `text.heading.className` to what no heading
 *   look changes, put size, weight and leading in `levels`, and mark the
 *   look's utilities for those important (`!text-[40px]`).
 * - **Groups and actions: leave out of the base what a look changes.**
 *   The Tailwind theme leaves an action's padding to its looks; a group
 *   look that only adds a box (background, border, radius, padding) to a
 *   wrapper whose base sets display and gap never conflicts.
 * - **Icons and images: the same.** A base `icon.className` that sets a size
 *   loses or wins against a look's size by stylesheet order; keep the base to
 *   what no look sets (`inline-flex`) and put sizes in the looks.
 *
 * React Native's theme merges with `tailwind-merge` instead, so none of this
 * applies there: a look's utility wins over the base's of the same kind.
 *
 * @group Theming
 */
export interface HtmlTheme {
  /**
   * The field shell, per widget: slots merged over `shell` for the shell
   * around that widget (`FieldShellProps.widget` — `select`, `checkList`,
   * or a third-party widget's own name). For a look whose shells differ by
   * widget. The shell also carries the name as `data-widget`.
   */
  shellFor: Partial<Record<string, DeepPartial<HtmlTheme["shell"]>>>;
  /**
   * The input frame, per widget: slots merged over `frame` for the frame
   * around that widget (`InputFrameProps.widget` — `textfield`, `select`), as
   * `shellFor` is for the shell. (A host stylesheet reaches a frame through
   * its shell's `data-widget`.)
   */
  frameFor: Partial<Record<string, Partial<HtmlTheme["frame"]>>>;
  /** The field shell. */
  shell: {
    /** The outer element, label above the control. */
    vertical: string;
    /** The outer element, label beside the control. */
    horizontal: string;
    /** The label. */
    label: string;
    /** The `<label>` that wraps a checkbox and its trailing text. */
    labelAfter: string;
    /** The wrapper around the control, under a leading label. */
    control: string;
    /** Help text. */
    help: string;
    /**
     * Help at the label's end (`helpPlacement: "labelEnd"`): the label and
     * its button side by side.
     */
    labelRow: string;
    /** The button that shows `labelEnd` help, beside the label. */
    helpButton: {
      /** Its element. */
      className: string;
      /** What it shows: by default the `info` icon. */
      icon: IconSpec;
      /** Its accessible name. Words, for assistive technology. */
      text: string;
      /** The words a field gives it (`helpLabel`), beside the icon. */
      labelClassName?: string;
    };
    /**
     * Draw `labelEnd` help as a component — a popover, a tooltip — in place
     * of the button that reveals it in place. It draws the trigger and
     * whatever shows the help; the shell keeps the help, visually hidden,
     * under the field's help id, so the control is described by it either
     * way. `null` uses `helpButton`.
     */
    renderHelp: ComponentType<HelpRenderProps> | null;
    /** A field's character count (`showCount`), within its limit. */
    count: string;
    /** The count past the limit, in place of `count`: one colour, not two. */
    countOver: string;
    /** The error. */
    error: string;
    /**
     * Draw the error as a component — an icon, a link — rather than a styled
     * paragraph. `null` uses `error`.
     */
    renderError: ((error: ReactNode, id: string) => ReactNode) | null;
    /**
     * The error in a tooltip on the control (`errorPlacement: "tooltip"`),
     * shown while the control is hovered or focused. Positioned by the
     * shell's inline style — the tooltip under its anchor, out of flow — so
     * it works with no stylesheet; these classes are its looks.
     */
    errorTooltip: {
      /** Around the control: what is hovered or focused, and what the tooltip hangs from. */
      anchor: string;
      /** The tooltip. */
      className: string;
    };
    /**
     * Draw the error tooltip as a component — a library's popover — around
     * the control. It shows the error however it likes; the shell keeps the
     * error, visually hidden, under the field's error id, so the control is
     * described by it either way. `null` uses `errorTooltip`.
     */
    renderErrorTooltip: ComponentType<ErrorTooltipRenderProps> | null;
    /** The required marker. */
    required: {
      /** Its element. */
      className: string;
      /** Its text. Empty for a marker drawn entirely in CSS. */
      text: string;
      /**
       * What a group that cannot carry `aria-required` (a check list) is
       * described with, visually hidden. Words, for assistive technology.
       */
      note: string;
    };
  };
  /** The input frame. */
  frame: {
    /** The frame. */
    className: string;
    /** The element around the native control, between the edge content. */
    slot: string;
    /** The native `<input>`, `<select>` or `<textarea>`. */
    input: string;
    /** Added for a `<textarea>`. */
    multiline: string;
    /**
     * Where a control's own `className` lands: on whichever element carries
     * the chrome. `"frame"` for a theme that borders the frame; `"input"` for
     * one that borders the input, as Bootstrap's `.form-control` does.
     */
    classNameOn: "frame" | "input";
  };
  /** The select. */
  select: {
    /** The empty option's text. */
    emptyText: string;
  };
  /** The checkbox. */
  checkbox: {
    /** The `<input type="checkbox">`. */
    input: string;
  };
  /** The radio group. */
  radio: {
    /** The group. */
    className: string;
    /** Around each option and its per-option content. */
    entryWrapper: string;
    /** The `<label>` around one input and its text. */
    entry: string;
    /** The `<input type="radio">`. */
    input: string;
    /** The option's text. */
    label: string;
  };
  /** A set of choices. */
  checkList: {
    /** The group. */
    className: string;
    /** The `<label>` around one checkbox and its text. */
    entry: string;
    /** The `<input type="checkbox">`. */
    input: string;
    /** The option's text. */
    label: string;
  };
  /** The read-only value. */
  displayOnly: {
    /** As a block. */
    className: string;
    /** Inside an inline group. */
    inline: string;
    /** Around a `startIcon` / `endIcon`, either side of the value. */
    icon: string;
  };
  /** The standard group. */
  contents: {
    /** The wrapper around title and body. */
    wrapper: string;
    /**
     * How a hidden region leaves the screen. It stays mounted either way —
     * each child clears its own value — and is always `inert`, marked
     * `data-hidden`.
     *
     * - `"attribute"`: the `hidden` attribute and `display: none`. Works with
     *   no CSS at all, and wins over a `display` the wrapper's classes set.
     * - `"class"`: `hidden` (below), whose CSS must hide it — a fade on the
     *   wrapper itself, keyed on `[data-hidden]`, say.
     * - `"collapse"`: an animated collapse. The wrapper adds `collapse`,
     *   which animates on `[data-collapsed]` (set a frame before a reveal
     *   opens, so there is a start), and once it has run (200ms) the wrapper
     *   is `display: none`, so its padding and its parent's gap go with it.
     *   It holds one extra element, `inner`, around title and body — the
     *   only mode that renders one, since a grid-rows collapse needs a single
     *   child. Anything styling the wrapper's children (a `layoutClass` gap
     *   between title and body) sees `inner` instead.
     *
     * Under a scope with transitions off every mode hides as `"attribute"`
     * does, and `"collapse"` renders no `inner`.
     */
    hideWith: "attribute" | "class" | "collapse";
    /** Added while hidden, under `hideWith: "class"`. It must hide. */
    hidden: string;
    /** Added to the wrapper under `hideWith: "collapse"`: the animation. */
    collapse: string;
    /** The element inside the wrapper under `hideWith: "collapse"`. */
    inner: string;
    /** The title. */
    title: string;
    /**
     * The standard body: always applied. Hooks and anything that is not
     * layout — the author's `className` adds to it.
     */
    body: string;
    /**
     * The body's layout when the author gives none. A group's `className`
     * **is** its layout, so it replaces this rather than merging with it: a
     * theme's `flex flex-col gap-4` would otherwise fight an author's `grid`
     * or `gap-1`, decided by stylesheet order.
     */
    layout: string;
    /**
     * Added for a section (`kind: "section"` — a `Section`, or any group
     * built with `{ scope: true }`) and only for one: the card around a
     * titled part of the form, without bordering every plain region.
     */
    section: {
      /** Added to the wrapper. */
      wrapper: string;
      /** Added to the title. */
      title: string;
      /** Added to the body. */
      body: string;
    };
    /** A body with a `layout`: the flex box. */
    flexBody: string;
    /** Its gap when the layout sets none. */
    flexGap: number | string;
  };
  /** The inline group. */
  inline: {
    /** The `<span>`. */
    wrapper: string;
    /** Its title. */
    title: string;
  };
  /**
   * Named looks (`look="card"` on a boundary), each a set of classes for the
   * parts of the boundary it styles — see {@link HtmlLook}. A look is *added*
   * to the slots above, on the same element. A name not here draws the base
   * look, with a warning in development; every element carries the name as
   * `data-look` either way, so a host's own stylesheet can hook it.
   *
   * The three emphases every theme draws for an action — `primary`,
   * `secondary`, `link` — are looks, and `secondary` is the fallback for an
   * action's unknown name.
   *
   * Added, not merged: see {@link HtmlTheme}.
   */
  looks: Record<"primary" | "secondary" | "link" | "group", HtmlLook> & Record<string, HtmlLook>;
  /**
   * What a style's `$name` refers to (`style={{ color: "$accent" }}`):
   * `colors` maps a token to a colour value. `$accent/10` is that colour at
   * 10%, for a `#rgb` / `#rrggbb` token.
   */
  tokens: {
    /** A token's name (`accent`, no `$`) to its colour value. */
    colors: Record<string, string>;
  };
  /** The `visibility` slot. */
  visibility: {
    /**
     * Animate a boundary leaving: {@link FadeVisibility}, which holds its last
     * frame for the exit. `false` hides at once ({@link DefaultVisibility}):
     * no wrapper element, no hold. A theme setting, so an app chooses it
     * where it chooses its look, not in its forms.
     */
    transitions: boolean;
    /**
     * The wrapper that holds a leaving boundary's last frame. It gets
     * `data-leaving` for the length of the exit; with no CSS for it the
     * content simply stays up that long, then goes.
     */
    fade: string;
  };
  /** The chrome-less collection. */
  elements: {
    /** The list. */
    className: string;
  };
  /** The feed: infinite scroll. */
  feed: {
    /** Around the rows. */
    className: string;
    /**
     * The words on the "Load more" action drawn under the rows — for anyone
     * who cannot scroll the end into view. `null`: no action, the list loads
     * on scrolling alone.
     */
    loadMore: ReactNode | null;
    /** What shows while a batch loads. */
    spinner: ReactNode;
    /** Around `spinner`. */
    spinnerClassName: string;
    /** The empty state when the author gives none. Legacy's web feed showed nothing. */
    empty?: ReactNode;
    /** Around the empty state. */
    emptyClassName: string;
    /** The end of the list when the author gives none. */
    end?: ReactNode;
    /** Around the end of the list. */
    endClassName: string;
  };
  /** The wrapper a display or a button sits in. */
  displayShell: {
    /**
     * Around a display. Not its colour: that is `color`, which a tone
     * replaces. The place for a display's base typography, which the text
     * inherits — so a text variant on the element wins over it whatever the
     * stylesheet order (see {@link HtmlTheme}).
     */
    display: string;
    /**
     * A display's base text colour, dropped when it has a tone — so a tone
     * replaces it rather than competing with it. Put a base colour here, not
     * on the text slot: the tone colours the wrapper and the text inherits
     * it, so a colour on the text itself masks every tone.
     */
    color: string;
    /** Around a button. */
    action: string;
    /**
     * Around a display with a `tone`, in place of `color`: its colour,
     * inherited by the text inside.
     */
    tones: Record<Tone, string>;
    /**
     * Around an **announced** display with a `tone`, in place of the tone's
     * class: a message the user must not miss — the box a refused submit's
     * error sits in, with its own colour — where a counter turning red past
     * its limit (toned, not announced) gets `tones` alone.
     */
    message: Record<Tone, string>;
  };
  /** The text display. */
  text: {
    /**
     * As a block. Keep it to what no text variant sets (`m-0`), with the base
     * typography on `displayShell.display`: a variant is added beside this
     * class, not merged over it (see {@link HtmlTheme}).
     */
    className: string;
    /** Inside an inline group. */
    inline: string;
    /**
     * Drawn as a heading (`heading`): `className` on every one, and the
     * level's class beside it — the level the form's outline gives the
     * place, 1 to 6. In place of the block `className`, not added to it.
     */
    heading: {
      /** On every heading. Keep it to what no heading variant changes. */
      className: string;
      /**
       * Beside it, by the heading's level: the size, weight and leading. A
       * heading variant lands on the same element, so its utilities for
       * these need `!` to win (see {@link HtmlTheme}).
       */
      levels: Record<1 | 2 | 3 | 4 | 5 | 6, string>;
    };
  };
  /** Rich text (`RichText`): the inline elements its markup draws. */
  richText: {
    /** `<strong>`, for `b` and `strong`. */
    strong: string;
    /** `<em>`, for `i` and `em`. */
    em: string;
    /** `<sup>`. */
    sup: string;
    /** `<sub>`. */
    sub: string;
    /** `<a>`. */
    link: string;
    /** `<img>`. */
    image: string;
  };
  /** The image display. */
  image: {
    /** The `<img>`. */
    className: string;
  };
  /** The HTML display. */
  html: {
    /** Its element. */
    className: string;
  };
  /** The icon display. */
  icon: {
    /** Its element. */
    className: string;
  };
  /** Buttons. */
  action: {
    /** Every button. */
    className: string;
    /** Every button's text. */
    textClassName: string;
    /**
     * Around every button's icon — or the busy spinner standing in for it —
     * so an icon is sized and spaced with the button, whatever element the
     * author's icon is.
     */
    iconClassName: string;
    /** Shown while an asynchronous handler runs. */
    busy: ReactNode;
  };
  /** The tab strip. */
  tabs: {
    /** The outer element. */
    className: string;
    /** The row of tabs. */
    list: string;
    /** One tab. */
    tab: string;
    /** Added to the active tab. */
    active: string;
    /** Added to every other tab. */
    inactive: string;
    /** The marker on a tab whose panel has an error. */
    invalidMarker: string;
    /** A panel. */
    panel: string;
  };
  /** The wizard. */
  wizard: {
    /** The row of steps. */
    steps: string;
    /** One step. */
    step: string;
    /** A page. */
    page: string;
    /** The Back / Next row. */
    nav: string;
  };
  /** The dialog. */
  dialog: {
    /** The `<dialog>`. */
    className: string;
    /** In design mode, drawn in place. */
    inline: string;
    /** The heading. */
    title: string;
    /** The button row. */
    actions: string;
  };
  /** The disclosure: a native `<details>`. */
  disclosure: {
    /** The `<details>`. */
    className: string;
    /** The `<summary>` — the toggle. */
    summary: string;
    /**
     * What the toggle shows beside its title — a chevron — in place of the
     * browser's own marker, which `summary` should then hide. `null` keeps the
     * browser's marker.
     */
    icon: IconSpec;
    /**
     * Which side of the title `icon` sits: `before`, or `after` for a
     * chevron at the title's end. The invalid marker stays after the title
     * either way.
     */
    iconPlacement: "before" | "after";
    /**
     * Around `icon`, `aria-hidden`. Marked `data-open` while open, so the
     * theme turns it.
     */
    iconClassName: string;
    /** Around the content. */
    content: string;
    /** On the toggle while a touched field inside shows an error. */
    invalidMarker: string;
  };
}

/**
 * One look: the classes it adds to each part of the boundary it styles. Any
 * part may be left out.
 *
 * - `shell` — what sits in the parent: a group's wrapper, a field's shell.
 * - `control` — the element the author's `className` styles: a group's body,
 *   a button, an image, a text display's element.
 * - `text` — the element's words: a button's text, a text display's inner span.
 * - `label` / `labelText` — a label's container and its words; one element on
 *   the web, so both land on it. A group's title.
 * - `icon` — around an action's icon and a field's start / end icons; on an icon
 *   display's own element. Where legacy put an `iconClass`.
 * - `entry` / `selected` / `notSelected` — a radio's option wrapper, and its two
 *   states; a tab strip's tab buttons, and whether each is the active one.
 * - `list` — a tab strip's row of tabs.
 * - `panel` — a tab strip's content panels, every one.
 *
 * A part is a class string, added to the slot's own; or `{ replace }`, which
 * stands in for the slot's own classes and for any part before it — legacy's
 * `"@ "` prefix. A group's `control` is the body's layout, and replaces the
 * theme's default layout as the author's `className` does.
 *
 * @group Theming
 */
export interface HtmlLook {
  /** What sits in the parent: a group's wrapper, a field's shell. */
  shell?: HtmlLookPart;
  /** The element the author's `className` styles: a group's body, a button, an image, a text display's element. */
  control?: HtmlLookPart;
  /** The element's words: a button's text, a text display's inner span. */
  text?: HtmlLookPart;
  /** A label's container; a group's title. */
  label?: HtmlLookPart;
  /** A label's words — the same element as `label` on the web. */
  labelText?: HtmlLookPart;
  /** Around an action's icon and a field's start / end icons; an icon display's own element. */
  icon?: HtmlLookPart;
  /** A radio's option wrapper, on every option; a tab strip's tab button, on every tab. */
  entry?: HtmlLookPart;
  /** A radio's option wrapper while it is the chosen one; the active tab's button. */
  selected?: HtmlLookPart;
  /** A radio's option wrapper while it is not; every other tab's button. */
  notSelected?: HtmlLookPart;
  /** A tab strip's row of tabs. */
  list?: HtmlLookPart;
  /** A tab strip's content panel, on every panel. */
  panel?: HtmlLookPart;
}

/**
 * What a look gives one element: **classes**, or **portable styles** drawn
 * inline, or both from different looks in a list.
 *
 * - a **string** is classes, added to the slot's own — what a Tailwind or
 *   Bootstrap theme writes;
 * - a **style** (`{ padding: 8 }`) is {@link PortableStyle}, drawn as an inline
 *   style — what a look written once for every platform writes;
 * - a **function of the state** returns one (`(s) => ({ opacity: s.pressed ? 0.7 : 1 })`),
 *   and may ask for `pressed`, `hovered`, `focused`, `invalid`, `disabled` or
 *   `width` (the window's, for a layout per screen size — `0` on a server
 *   render, so the narrowest, then the real one after hydration). The
 *   implementation only tracks what a function in the look is there to read;
 * - `{ replace }` of any of these stands in for the slot's own classes and
 *   for every part before it, styles included.
 *
 * An inline style beats a class, and one that is not portable — `:hover`, a
 * media query, a grid — is a class look, named in the theme.
 *
 * @group Theming
 */
export type HtmlLookPart =
  | string
  | PortableStyle
  | ((state: LookState) => PortableStyle)
  | {
      /** Stands in for the slot's own classes and every part before it. */
      replace: string | PortableStyle | ((state: LookState) => PortableStyle);
    };

/**
 * Every property optional, recursively — except functions and React nodes,
 * which are replaced whole.
 *
 * @group Theming
 */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (...args: never[]) => unknown
    ? T[K]
    : T[K] extends object
      ? T[K] extends IconSpec
        ? T[K]
        : DeepPartial<T[K]>
      : T[K];
};

/**
 * What a host supplies: any subset of {@link HtmlTheme}. A slot given
 * **replaces** the enclosing theme's; it does not append to it.
 *
 * @group Theming
 */
export type PartialHtmlTheme = DeepPartial<HtmlTheme>;

/**
 * The theme in effect when no provider sets one: **hook classes only** — one
 * stable, `rxf-`-prefixed name per element and state, and no styling. A form
 * renders and behaves with no CSS at all; a host that wants a look targets
 * these names with its own CSS, or uses {@link tailwindHtmlTheme}.
 *
 * @group Theming
 */
export const defaultHtmlTheme: HtmlTheme = {
  shellFor: {},
  frameFor: {},
  shell: {
    vertical: "rxf-shell rxf-shell--vertical",
    horizontal: "rxf-shell rxf-shell--horizontal",
    label: "rxf-label",
    labelAfter: "rxf-label-after",
    control: "rxf-control",
    help: "rxf-help",
    labelRow: "rxf-label-row",
    helpButton: {
      className: "rxf-help-button",
      icon: { name: "info" },
      text: "Help",
    },
    error: "rxf-error",
    renderError: null,
    errorTooltip: { anchor: "rxf-error-anchor", className: "rxf-error-tooltip" },
    renderErrorTooltip: null,
    renderHelp: null,
    required: { className: "rxf-required", text: "*", note: "Required" },
    count: "rxf-count",
    countOver: "rxf-count rxf-count-over",
  },
  frame: {
    className: "rxf-frame",
    slot: "rxf-slot",
    input: "rxf-input",
    multiline: "",
    classNameOn: "frame",
  },
  select: { emptyText: "" },
  checkbox: { input: "" },
  radio: {
    className: "rxf-radio",
    entryWrapper: "rxf-radio-entry",
    entry: "rxf-radio-option",
    input: "",
    label: "",
  },
  checkList: {
    className: "rxf-checklist",
    entry: "rxf-checklist-option",
    input: "",
    label: "",
  },
  displayOnly: {
    className: "rxf-readonly",
    inline: "rxf-readonly-inline",
    icon: "rxf-readonly-icon",
  },
  contents: {
    wrapper: "rxf-contents",
    hideWith: "attribute",
    hidden: "",
    collapse: "",
    inner: "rxf-contents-inner",
    title: "rxf-group-title",
    body: "rxf-contents-body",
    layout: "",
    section: {
      wrapper: "rxf-section",
      title: "rxf-section-title",
      body: "rxf-section-body",
    },
    flexBody: "rxf-contents-flex",
    flexGap: 16,
  },
  inline: { wrapper: "rxf-inline", title: "rxf-group-title" },
  tokens: { colors: {} },
  looks: {
    primary: { control: "rxf-btn--primary" },
    secondary: { control: "rxf-btn--secondary" },
    link: { control: "rxf-btn--link" },
    // No button: the action's children are the content. Styles, not a class,
    // since this theme must work with no stylesheet.
    group: {
      control: {
        replace: { backgroundColor: "transparent", borderWidth: 0, padding: 0, textAlign: "left" },
      },
    },
  },
  visibility: { transitions: true, fade: "rxf-fade" },
  elements: { className: "rxf-elements" },
  feed: {
    className: "rxf-feed",
    loadMore: "Load more",
    spinner: <span className="rxf-spinner" />,
    spinnerClassName: "rxf-feed-loading",
    emptyClassName: "rxf-feed-empty",
    endClassName: "rxf-feed-end",
  },
  displayShell: {
    display: "rxf-display",
    color: "",
    action: "rxf-action",
    tones: {
      error: "rxf-tone-error",
      warning: "rxf-tone-warning",
      info: "rxf-tone-info",
      success: "rxf-tone-success",
    },
    message: {
      error: "rxf-message rxf-tone-error",
      warning: "rxf-message rxf-tone-warning",
      info: "rxf-message rxf-tone-info",
      success: "rxf-message rxf-tone-success",
    },
  },
  text: {
    className: "rxf-text",
    inline: "rxf-text",
    heading: {
      className: "rxf-heading",
      levels: {
        1: "rxf-heading-1",
        2: "rxf-heading-2",
        3: "rxf-heading-3",
        4: "rxf-heading-4",
        5: "rxf-heading-5",
        6: "rxf-heading-6",
      },
    },
  },
  richText: {
    strong: "rxf-strong",
    em: "rxf-em",
    sup: "rxf-sup",
    sub: "rxf-sub",
    link: "rxf-link",
    image: "rxf-rich-image",
  },
  image: { className: "rxf-image" },
  html: { className: "rxf-html" },
  icon: { className: "rxf-icon" },
  action: {
    className: "rxf-btn",
    textClassName: "",
    iconClassName: "rxf-btn-icon",
    busy: <span className="rxf-spinner" />,
  },
  tabs: {
    className: "rxf-tabs",
    list: "rxf-tabstrip",
    tab: "rxf-tab",
    active: "rxf-tab--active",
    inactive: "",
    invalidMarker: "rxf-tab-dot",
    panel: "rxf-tabpanel",
  },
  wizard: {
    steps: "rxf-steps",
    step: "rxf-step",
    page: "rxf-wizard-page",
    nav: "rxf-row",
  },
  dialog: {
    className: "rxf-modal",
    inline: "rxf-modal-inline",
    title: "rxf-modal-title",
    actions: "rxf-row",
  },
  disclosure: {
    className: "rxf-disclosure",
    summary: "rxf-disclosure-summary",
    icon: null,
    iconPlacement: "before",
    iconClassName: "rxf-disclosure-icon",
    content: "rxf-disclosure-content",
    invalidMarker: "rxf-disclosure-dot",
  },
};

/**
 * The Tailwind look: every hook class, plus Tailwind utilities. Nothing is
 * shipped as CSS — the host's own Tailwind build generates it, once the
 * package is in its scan (`@source` in v4, `content` in v3).
 *
 * Written for **Tailwind 3.4 and 4 alike**, because the two adopters are on
 * 3.4 and this repo on 4: explicit colours and widths wherever a default
 * changed between them (`border`, `ring`), none of the renamed utilities
 * (`shadow-sm`, bare `rounded` / `shadow`, `outline-none`), no
 * `bg-opacity-*`, opacity modifiers from 3.4's scale only, and no stacked
 * variants (v4 reversed their order) — a single arbitrary variant instead,
 * `[&[data-active]_button]:…`. **Does not presuppose preflight** — ServiceTas
 * runs without it (`corePlugins: { preflight: false }`) — so each slot
 * resets what preflight would have: a `<button>`'s border, background and font, a `<p>`'s
 * margin.
 *
 * Legacy `defaultTailwindTheme`'s classes where legacy had real ones (group
 * bodies, the tab strip, errors, radios); where legacy leaned on host CSS —
 * `form-control` inputs, a `primary` palette — the standard palette instead,
 * so the theme stands on its own.
 *
 * @group Theming
 */
export const tailwindHtmlTheme: HtmlTheme = {
  shellFor: {},
  frameFor: {},
  shell: {
    vertical: "rxf-shell rxf-shell--vertical flex min-w-0 flex-col gap-1",
    horizontal:
      "rxf-shell rxf-shell--horizontal flex min-w-0 flex-row items-baseline gap-3",
    label: "rxf-label text-sm font-semibold text-gray-700",
    labelAfter: "rxf-label-after inline-flex items-center gap-2 cursor-pointer",
    control: "rxf-control block",
    help: "rxf-help m-0 text-xs text-gray-500",
    labelRow: "rxf-label-row inline-flex items-center gap-1",
    helpButton: {
      className:
        "rxf-help-button inline-flex cursor-pointer items-center border-0 bg-transparent p-0 leading-none text-gray-500 hover:text-gray-700",
      icon: { name: "info" },
      text: "Help",
    },
    // layout.errorClass
    error: "rxf-error m-0 text-sm text-red-500",
    renderError: null,
    errorTooltip: {
      anchor: "rxf-error-anchor block",
      className:
        "rxf-error-tooltip mt-1 w-max max-w-xs rounded bg-red-600 px-2 py-1 text-xs font-medium text-white shadow-md",
    },
    renderErrorTooltip: null,
    renderHelp: null,
    // label.requiredElement
    required: { className: "rxf-required text-red-500", text: " *", note: "Required" },
    count: "rxf-count m-0 text-xs text-gray-500",
    countOver: "rxf-count rxf-count-over m-0 text-xs text-red-600",
  },
  frame: {
    className:
      "rxf-frame box-border flex w-full items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 data-[multiline]:items-start data-[focused]:border-blue-600 data-[focused]:ring-2 data-[focused]:ring-blue-600/20 data-[invalid]:border-red-600 data-[disabled]:bg-gray-100 data-[disabled]:text-gray-400 data-[readonly]:bg-gray-50",
    slot: "rxf-slot inline-flex text-sm text-gray-400",
    input:
      "rxf-input min-w-0 flex-1 border-0 bg-transparent p-0 outline-0 text-inherit [font:inherit]",
    multiline: "resize-y whitespace-pre-wrap",
    classNameOn: "frame",
  },
  select: { emptyText: "" },
  checkbox: { input: "h-4 w-4" },
  // data.checkOptions
  radio: {
    className: "rxf-radio flex items-center gap-4",
    entryWrapper: "rxf-radio-entry",
    entry: "rxf-radio-option flex items-center gap-1 cursor-pointer",
    input: "h-4 w-4",
    label: "",
  },
  checkList: {
    className: "rxf-checklist flex flex-col gap-1.5",
    entry: "rxf-checklist-option flex items-center gap-1 cursor-pointer",
    input: "h-4 w-4",
    label: "",
  },
  displayOnly: {
    className: "rxf-readonly flex items-center gap-1.5 min-h-[1.5em] py-1.5",
    inline: "rxf-readonly-inline font-semibold",
    icon: "rxf-readonly-icon inline-flex items-center",
  },
  contents: {
    wrapper: "rxf-contents",
    // The collapse: grid rows 1fr → 0fr and a fade, keyed on data-collapsed.
    hideWith: "collapse",
    hidden: "",
    collapse:
      "grid grid-rows-[1fr] opacity-100 transition-[grid-template-rows,opacity] duration-200 data-[collapsed]:grid-rows-[0fr] data-[collapsed]:opacity-0 data-[collapsed]:pointer-events-none",
    inner: "rxf-contents-inner min-h-0 overflow-hidden",
    // group.groupLabelClass
    title: "rxf-group-title font-bold",
    // group.standardClassName / flexClassName
    body: "rxf-contents-body",
    layout: "flex flex-col gap-4",
    section: {
      wrapper: "rxf-section",
      title: "rxf-section-title",
      body: "rxf-section-body",
    },
    flexBody: "rxf-contents-flex gap-2",
    flexGap: "0.5rem",
  },
  // group.inlineClass
  inline: { wrapper: "rxf-inline", title: "rxf-group-title" },
  tokens: { colors: {} },
  looks: {
    primary: { control: "rxf-btn--primary bg-blue-600 px-3 py-2 text-white hover:bg-blue-700" },
    secondary: {
      control:
        "rxf-btn--secondary border-gray-300 bg-white px-3 py-2 text-gray-700 hover:bg-gray-50",
    },
    link: { control: "rxf-btn--link bg-transparent text-blue-600 underline" },
    group: { control: { replace: "rxf-btn--group border-0 bg-transparent p-0 text-left" } },
  },
  visibility: {
    transitions: true,
    // Inline in prose, where a block wrapper would break the sentence.
    fade: "rxf-fade transition-[opacity,transform] duration-200 data-[leaving]:-translate-y-1 data-[leaving]:opacity-0 [.rxf-inline_&]:inline",
  },
  elements: { className: "rxf-elements flex flex-col gap-2.5" },
  feed: {
    className: "rxf-feed flex flex-col gap-2.5",
    loadMore: "Load more",
    spinner: (
      <span className="rxf-spinner inline-block h-6 w-6 animate-spin rounded-full border-2 border-current border-r-transparent" />
    ),
    spinnerClassName: "rxf-feed-loading flex justify-center my-6",
    emptyClassName: "rxf-feed-empty py-6 text-center",
    endClassName: "rxf-feed-end py-4 text-center text-sm text-gray-500",
  },
  displayShell: {
    display: "rxf-display block [.rxf-inline_&]:inline",
    color: "",
    action: "rxf-action inline-block [.rxf-inline_&]:inline",
    tones: {
      error: "rxf-tone-error text-red-700",
      warning: "rxf-tone-warning text-amber-700",
      info: "rxf-tone-info text-sky-700",
      success: "rxf-tone-success text-green-700",
    },
    message: {
      error: "rxf-message rxf-tone-error text-red-700",
      warning: "rxf-message rxf-tone-warning text-amber-700",
      info: "rxf-message rxf-tone-info text-sky-700",
      success: "rxf-message rxf-tone-success text-green-700",
    },
  },
  text: {
    className: "rxf-text m-0",
    inline: "rxf-text",
    heading: {
      // A group title's look at every level, as the group titles have: a
      // heading's rank is the outline's, and sizes per level are the app's.
      // The weight is on the levels, beside where a heading variant's lands.
      className: "rxf-heading m-0",
      levels: {
        1: "rxf-heading-1 font-bold",
        2: "rxf-heading-2 font-bold",
        3: "rxf-heading-3 font-bold",
        4: "rxf-heading-4 font-bold",
        5: "rxf-heading-5 font-bold",
        6: "rxf-heading-6 font-bold",
      },
    },
  },
  richText: {
    strong: "rxf-strong font-bold",
    em: "rxf-em italic",
    sup: "rxf-sup",
    sub: "rxf-sub",
    link: "rxf-link text-blue-600 underline",
    // Inline in the words, never wider than what holds them.
    image: "rxf-rich-image inline-block max-w-full",
  },
  // Never wider than what holds it.
  image: { className: "rxf-image max-w-full" },
  html: { className: "rxf-html" },
  icon: { className: "rxf-icon" },
  // action.buttonClass, over the standard palette in place of `primary-500`.
  action: {
    className:
      // No padding here: the looks set it, since a look's `px-0` cannot
      // beat a base `px-3` (Tailwind resolves the two by stylesheet order).
      "rxf-btn inline-flex items-center gap-1.5 rounded-lg border border-transparent text-sm [font:inherit] disabled:cursor-not-allowed disabled:opacity-75",
    textClassName: "",
    iconClassName: "rxf-btn-icon inline-flex items-center",
    busy: (
      <span className="rxf-spinner inline-block h-2.5 w-2.5 animate-spin rounded-full border-2 border-current border-r-transparent" />
    ),
  },
  // group.tabs, dark: variants dropped.
  tabs: {
    className: "rxf-tabs",
    list: "rxf-tabstrip flex flex-wrap text-sm font-medium text-center text-gray-500 border-b border-gray-200",
    // A <button>: border-0 and the background reset what preflight would.
    tab: "rxf-tab me-2 inline-flex items-center justify-center p-4 border-0 border-b-2 bg-transparent [font:inherit] group",
    active: "rxf-tab--active text-blue-600 border-blue-600 rounded-t-lg active",
    inactive:
      "border-transparent rounded-t-lg hover:text-gray-600 hover:border-gray-300 cursor-pointer",
    invalidMarker: "rxf-tab-dot ml-1 text-[9px] text-red-600",
    panel: "rxf-tabpanel my-2",
  },
  wizard: {
    steps:
      "rxf-steps mb-4 mt-0 flex list-none gap-1.5 border-b border-gray-200 p-0",
    step: "rxf-step [&_button]:border-0 [&_button]:border-b-2 [&_button]:[font:inherit] [&_button]:border-transparent [&_button]:bg-transparent [&_button]:px-2.5 [&_button]:py-2 [&_button]:text-sm [&_button]:text-gray-600 [&[data-active]_button]:border-blue-600 [&[data-active]_button]:text-blue-600 [&[data-invalid]_button]:text-red-600",
    page: "rxf-wizard-page",
    nav: "rxf-row flex items-end gap-2",
  },
  dialog: {
    className:
      "rxf-modal min-w-[360px] rounded-lg border border-gray-300 p-5 shadow-[0_12px_40px_rgba(0,0,0,0.18)] backdrop:bg-black/40",
    inline:
      "rxf-modal-inline rounded-lg border border-dashed border-gray-400 p-3",
    title: "rxf-modal-title m-0 mb-3 block text-base font-semibold",
    actions: "rxf-row flex justify-end gap-2",
  },
  disclosure: {
    className: "rxf-disclosure",
    // The browser's marker hidden: the theme draws its own, turned when open.
    summary:
      "rxf-disclosure-summary flex cursor-pointer list-none items-center gap-1.5 select-none font-medium text-gray-700 [&::-webkit-details-marker]:hidden",
    icon: { name: "chevron-right" },
    iconPlacement: "before",
    iconClassName:
      "rxf-disclosure-icon inline-block transition-transform duration-150 data-[open]:rotate-90",
    content: "rxf-disclosure-content mt-2",
    invalidMarker: "rxf-disclosure-dot ml-1 text-[9px] text-red-600",
  },
};

/**
 * The theme in effect at this position, fully resolved — with the looks the
 * form brought (`useFormLooks`) beneath the theme's own: a name the theme
 * defines is the host's, and wins.
 *
 * @group Theming
 */
export function useHtmlTheme(): HtmlTheme {
  const theme = useContext(ThemeContext);
  const form = useFormLooks();
  return useMemo(
    () => (Object.keys(form).length === 0 ? theme : { ...theme, looks: { ...form, ...theme.looks } }),
    [theme, form],
  );
}

const ThemeContext = createContext<HtmlTheme>(defaultHtmlTheme);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return (
    typeof v === "object" &&
    v !== null &&
    !Array.isArray(v) &&
    !isValidElement(v) &&
    !isIconRef(v as IconSpec)
  );
}

/**
 * Over wins, slot by slot: an overlay **replaces** a slot rather than
 * appending to it. A theme names the class an element has; appending is what
 * the author's class props are for.
 */
function mergeTheme<T>(base: T, over: DeepPartial<T> | undefined): T {
  if (!over) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) continue;
    const b = out[k];
    out[k] = isPlainObject(v) && isPlainObject(b) ? mergeTheme(b, v) : v;
  }
  return out as T;
}

/**
 * The props of {@link HtmlThemeProvider}.
 *
 * @group Theming
 */
export interface HtmlThemeProviderProps {
  /**
   * Slots to replace, over the enclosing theme. Pass a module constant or a
   * memoised object: a new object every render re-renders every field below.
   */
  theme: PartialHtmlTheme;
  /** The region it applies to. */
  children: ReactNode;
}

/**
 * Apply a theme to a region, merged over the enclosing one — so providers
 * nest, and a per-form overlay is one more provider on top of an app's base
 * theme. The merge runs when the parent theme or `theme` changes identity,
 * not on every render.
 *
 * @group Theming
 */
export function HtmlThemeProvider({
  theme,
  children,
}: HtmlThemeProviderProps): ReactNode {
  const parent = useHtmlTheme();
  const resolved = useMemo(() => mergeTheme(parent, theme), [parent, theme]);
  return <ThemeContext.Provider value={resolved}>{children}</ThemeContext.Provider>;
}
