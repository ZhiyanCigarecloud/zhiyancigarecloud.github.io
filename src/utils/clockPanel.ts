/** Panel coordinates within the safe-area container, not the whole viewport. */
export function clockPanelPlacement(
  width: number, height: number,
  ballX: number, ballY: number, ballWidth: number, ballHeight: number,
) {
  const gap = 10;
  const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));
  // Keep the original 440px square on larger screens and 300px minimum width
  // where available. The safe-area container is the hard size limit.
  const side = Math.max(0, Math.min(440, width, height - ballHeight - 2 * gap));
  const panelWidth = Math.min(width, Math.max(Math.min(300, width), side));
  let panelHeight = Math.min(height, Math.max(Math.min(160, height), side));
  const above = ballY - gap;
  const below = height - ballY - ballHeight - gap;
  const left = ballX - gap;
  const right = width - ballX - ballWidth - gap;
  let x = ballX + (ballWidth - panelWidth) / 2;
  let y: number;
  // Prefer the familiar position above the ball, then below it. If neither
  // fits vertically, try beside the ball before clamping inside the viewport.
  if (above >= panelHeight) {
    y = ballY - gap - panelHeight;
  } else if (below >= panelHeight) {
    y = ballY + ballHeight + gap;
  } else if (Math.max(left, right) >= panelWidth) {
    x = right >= left ? ballX + ballWidth + gap : ballX - gap - panelWidth;
    y = ballY + (ballHeight - panelHeight) / 2;
  } else {
    // On a narrow screen there may be no room for a full-size side panel.
    // Reduce only its height (the iframe can scroll) rather than letting the
    // button cover the timer controls. Exceptionally short screens retain the
    // minimum usable height and the button stays accessible above the iframe.
    const available = Math.max(above, below);
    if (available >= 160) panelHeight = Math.min(panelHeight, available);
    y = above >= below ? ballY - gap - panelHeight : ballY + ballHeight + gap;
  }
  return {
    x: clamp(x, width - panelWidth),
    y: clamp(y, height - panelHeight),
    width: panelWidth,
    height: panelHeight,
  };
}
