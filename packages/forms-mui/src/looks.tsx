import type { CSSProperties, ReactNode } from "react";
import type { ButtonProps, SxProps, Theme, TypographyProps } from "@mui/material";
import type { LookState } from "@rx-controls/forms-react";
import { createLooksContext } from "@rx-controls/forms-html/shared";

/**
 * A style, or one computed from the MUI theme and the look's state (`width`,
 * the window's, for a look that depends on the screen) — what a group look
 * gives each of its elements.
 *
 * @group Theming
 */
export type MuiStyle = CSSProperties | ((theme: Theme, state: LookState) => CSSProperties);

/**
 * A field look's part: MUI's `sx`, or a function of the theme and the look's
 * state returning one. `sx` already has MUI's own states (`&.Mui-focused`) and
 * breakpoints; the state argument is the same `LookState` every implementation
 * hands a look, so one look reads the same everywhere.
 *
 * @group Theming
 */
export type MuiFieldPart = SxProps<Theme> | ((theme: Theme, state: LookState) => SxProps<Theme>);

/**
 * A group's named look: a style for each of its elements.
 *
 * @group Theming
 */
export interface MuiGroupLook {
  /** The wrapper around title and body. */
  wrapper?: MuiStyle;
  /** The title. */
  title?: MuiStyle;
  /** The body. */
  body?: MuiStyle;
}

/**
 * A tab strip's named look: a style for each of its elements, laid over MUI's
 * own and under the boundary's `style` / `tabStyle` / `panelStyle`. An
 * invalid tab keeps its error colour whatever a look's colour says.
 *
 * @group Theming
 */
export interface MuiTabsLook {
  /** The element around the strip and its panels. */
  container?: MuiStyle;
  /** The row of tabs (MUI's `Tabs`). */
  list?: MuiStyle;
  /** Every tab button (MUI's `Tab`), its words included. */
  tab?: MuiStyle;
  /** The active tab's button, over `tab`. */
  selected?: MuiStyle;
  /** Every content panel. An inactive one stays hidden. */
  panel?: MuiStyle;
}

/**
 * A text field's named look: MUI's own `sx` for each of its elements, so a look
 * can reach the theme (`(t) => …`) and the component's states
 * (`"&.Mui-focused"`, `"&.Mui-error"`) the way MUI styling does.
 *
 * @group Theming
 */
export interface MuiFieldLook {
  /** The `FormControl` around label, frame and message. */
  shell?: MuiFieldPart;
  /** The label. */
  label?: MuiFieldPart;
  /** The outlined frame (`OutlinedInput`'s root). */
  control?: MuiFieldPart;
  /** The input's own text, inside the frame. */
  text?: MuiFieldPart;
}

/**
 * What the form's named looks are under MUI — the form names a role
 * ("lead", "card", "quiet"), and this says what MUI draws for it.
 *
 * @group Theming
 */
export interface MuiLooks {
  /** A `TextDisplay`'s looks: props for MUI's `Typography`, over its own. */
  text?: Record<string, Pick<TypographyProps, "variant" | "color" | "sx">>;
  /** A group's looks: a style per element. */
  group?: Record<string, MuiGroupLook>;
  /** A tab strip's looks: a style per element. */
  tabs?: Record<string, MuiTabsLook>;
  /** A text field's looks: `sx` per element. */
  field?: Record<string, MuiFieldLook>;
  /**
   * An action's looks beyond `primary` / `secondary` / `link`, which MUI
   * draws as `contained` / `outlined` / `text`: props for MUI's `Button`. A
   * name given here for one of the three replaces it.
   */
  action?: Record<string, Pick<ButtonProps, "variant" | "color" | "size" | "sx">>;
  /** An `ImageDisplay`'s looks: a style on the image. */
  image?: Record<string, MuiStyle>;
  /** An `IconDisplay`'s looks: a style on the glyph, over its own size. */
  icon?: Record<string, MuiStyle>;
}

const { Provider, useLooks } = createLooksContext<MuiLooks>("MuiLooksProvider");

/**
 * The props of {@link MuiLooksProvider}.
 *
 * @group Theming
 */
export interface MuiLooksProviderProps {
  /** Looks for this region, merged over any enclosing provider's. */
  looks: MuiLooks;
  /** The region. */
  children: ReactNode;
}

/**
 * Name the form's looks for MUI, for a region of the app. Nests: a look
 * given replaces the one of the same name above it. Pass a module constant
 * or a memoised object, so the region does not re-resolve every render.
 *
 * @group Theming
 */
export function MuiLooksProvider(props: MuiLooksProviderProps): ReactNode {
  return <Provider {...props} />;
}

/** The looks in effect here. */
export const useMuiLooks: () => MuiLooks = useLooks;
