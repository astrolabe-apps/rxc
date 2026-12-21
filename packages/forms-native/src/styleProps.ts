/**
 * The one place an element's styling becomes props.
 *
 * Every `View`, `Text`, `Pressable`, `TextInput` and `Image` in `native.tsx`
 * gets its styling through {@link sp}, and nowhere else:
 *
 * ```tsx
 * <View {...sp(theme.x, look.box, own.box)}>
 * ```
 *
 * **The contract.** `sp` takes the style pieces already resolved for one
 * element, in layering order (the theme's slot, the look's part, the
 * author's own — later wins), each a React Native style object or a falsy
 * value for "nothing", and returns the props to spread onto the component.
 * It decides nothing about *what* the pieces are; it only says how they reach
 * the element.
 *
 * In this build that is `{ style }`, the pieces merged into one object (a
 * shorthand clearing what it covers: see `COVERS`). A build that also draws
 * classes (a `className`, say) replaces this module and nothing else: the
 * pieces it is handed are the same, and it may turn them into `className`,
 * `style` or both.
 */

/** One piece of an element's styling: a style object, or nothing. */
export type StylePiece = object | false | null | undefined;

/** Pieces, nested: an array of them is flattened in order. */
export type StylePieces = readonly (StylePiece | StylePieces)[];

/** What {@link sp} returns: the props to spread onto a React Native component. */
export interface StyleProps {
  /** Typed `never`: assignable to any React Native component's own `style`. */
  style: never;
}

/**
 * For each shorthand, the more specific properties it covers. React Native
 * lets the more specific win whatever the order — `paddingHorizontal: 16` in
 * the theme beats `padding: 0` in a look layered after it — where CSS lets
 * the later win. So a piece setting a shorthand clears what it covers from
 * the pieces before it, and layering means what it says on both platforms.
 */
const COVERS: Record<string, readonly string[]> = (() => {
  const covers: Record<string, string[]> = {};
  for (const box of ["padding", "margin"]) {
    const horizontal = ["Left", "Right", "Start", "End"].map((s) => box + s);
    const vertical = ["Top", "Bottom"].map((s) => box + s);
    covers[box] = [box + "Horizontal", box + "Vertical", ...horizontal, ...vertical];
    covers[box + "Horizontal"] = horizontal;
    covers[box + "Vertical"] = vertical;
  }
  return covers;
})();

/** The props that style an element from its pieces, in layering order. */
export function sp(...pieces: (StylePiece | StylePieces)[]): StyleProps {
  const flat: object[] = [];
  const add = (p: StylePiece | StylePieces): void => {
    if (Array.isArray(p)) p.forEach(add);
    else if (p) flat.push(p as object);
  };
  pieces.forEach(add);
  if (!flat.length) return { style: undefined as never };
  // One object, later pieces over earlier, a shorthand clearing what it covers.
  const style: Record<string, unknown> = {};
  for (const piece of flat) {
    for (const [key, value] of Object.entries(piece)) {
      // An undefined unsets, as React Native's own flattening has it.
      if (value !== undefined)
        for (const covered of COVERS[key] ?? []) if (!(covered in piece)) delete style[covered];
      style[key] = value;
    }
  }
  return { style: style as never };
}
