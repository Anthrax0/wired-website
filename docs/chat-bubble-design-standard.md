# WIRED — Mandatory chat bubble design standard

Owner-approved 2026-12-12. Applies to every current and future chat bubble aesthetic, in global and community chats, previews, and all supported viewport sizes.

## Required behavior

- Start at a compact content-sized minimum (44 × 44 CSS pixels is the current cosmetic baseline). A single character must look intentional; do not force wide message artwork or a full-row width. Preserve each theme's own shape; only circular designs must start circular.
- Grow horizontally with text up to the available message width, then grow vertically as lines wrap. Handle long unbroken words and multiline messages without clipping or horizontal overflow. Do not impose a fixed aspect ratio or fixed height on longer messages.
- Never stretch a complete raster bubble or scale decorative imagery with the message box. Separate the center fill, corners, edges, patterns, and decorative emblems. Preserve fixed corner geometry and border thickness; extend edges or repeat textures at a fixed scale in both axes. Keep emblem artwork (such as fruit stems or fox heads) at a fixed size and anchored to its intended position, including top-center when specified.
- Keep the message interior readable; artwork must not obstruct text or controls. Match the actual aesthetic's palette; neon effects are only for intentionally neon themes. Preserve existing theme identity rather than applying one generic shape or palette to every theme.

## Release acceptance gate

For every affected aesthetic, verify one character, a short word, a wide single-line message, a wrapped multiline message, and long unbroken text at mobile and desktop widths. Verify the same rendering in actual global/community chats and previews. Check that borders, patterns, corner pieces and decorative emblems retain their dimensions and proportions in both growth directions. Reject any design with warped imagery, stretched seeds/circuit patterns, text overlap or overflow. Update automated browser regression tests and visually inspect representative sizes before marking the design verified or deploying. A static concept alone is not proof of responsive rendering.

## Illustrated nine-slice artwork (owner-approved)

New illustrated skins must define their own source slices and matching fixed destination widths, using uniform artwork scale. Keep all unique decorations entirely in fixed corners, or in separate fixed-size anchored layers for motifs such as a center-top emblem. Straight edge seams may stretch only along their length; a plain interior may grow in both dimensions. Tile patterned seams at native scale instead of stretching motifs. Do not shrink fixed decorations to fit longer messages. Design the compact minimum around a one-character message; avoid unnecessary header space and wide source art that forces a wide minimum. Use a consistent maximum width for all skins. Test in both directions at phone and desktop widths, including a long unbroken token.

The branch pilot uses wired-bubbles.css with a revised watermelon skin in the actual shared profile-chat-text class and a pig prototype on nine-slice-bubble-test.html. The other skins remain unchanged until their artwork has been individually sliced and visually accepted. Keep original artwork files intact. Do not merge/deploy the pilot before checking actual chat and shop/profile previews on mobile and desktop.

## Shape-independent fixed-region scaling (owner-approved)

Nine-slice or equivalent fixed-region scaling is mandatory for illustrated bubbles. Rectangular silhouettes are not required. Circular designs must begin circular at their compact minimum, expand into capsules horizontally or rounded shapes vertically, and keep corner radii, rind thickness and motif geometry fixed. Use separately anchored artwork for center-top stems or other unique decorations. A border-art overlay may decouple fixed art slice sizes from text padding, eliminating wasted space. Patterned expansion seams must tile at native scale; only plain seams and fills may stretch. Test circle, wide, tall and narrow-mobile cases; do not require circular aspect ratio for longer messages. Preserve the shared maximum message width and do not deploy unverified visual changes.
