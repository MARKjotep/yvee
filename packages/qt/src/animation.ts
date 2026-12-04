export type SlideDirection = "up" | "down" | "left" | "right";

export function fadeIn(): Keyframe[] {
  return [{ opacity: 0 }, { opacity: 1 }];
}

export function fadeOut(): Keyframe[] {
  return [{ opacity: 1 }, { opacity: 0 }];
}

function translation(direction: SlideDirection, distance: number): string {
  switch (direction) {
    case "up": return `0 ${-distance}px`;
    case "down": return `0 ${distance}px`;
    case "left": return `${-distance}px 0`;
    case "right": return `${distance}px 0`;
  }
}

/** Move into place toward the given direction. Distance is in CSS pixels. */
export function slideIn(direction: SlideDirection = "up", distance = 16): Keyframe[] {
  return [{ translate: translation(direction, -distance) }, { translate: "0 0" }];
}

/** Move away from the resting position toward the given direction. */
export function slideOut(direction: SlideDirection = "up", distance = 16): Keyframe[] {
  return [{ translate: "0 0" }, { translate: translation(direction, distance) }];
}

export function popIn(from = 0.95): Keyframe[] {
  return [{ opacity: 0, scale: from }, { opacity: 1, scale: 1 }];
}

export function pulse(minOpacity = 0.55): Keyframe[] {
  return [{ opacity: 1 }, { opacity: minOpacity }, { opacity: 1 }];
}

export function spin(): Keyframe[] {
  return [{ rotate: "0deg" }, { rotate: "360deg" }];
}

export function shake(axis: "X" | "Y" = "Y"): Keyframe[] {
  return [0, 5, -5, 5, 0].map(distance => ({
    translate: axis === "X" ? `${distance}px 0` : `0 ${distance}px`,
  }));
}

export function color(colors: string | readonly string[]): Keyframe[] {
  const values = typeof colors === "string" ? [colors] : colors;
  return values.map(color => ({ color }));
}

export function backgroundColor(colors: string | readonly string[]): Keyframe[] {
  const values = typeof colors === "string" ? [colors] : colors;
  return values.map(backgroundColor => ({ backgroundColor }));
}

export function bounce(scale = 1): Keyframe[] {
  return [0.5, scale, 1].map(value => ({ scale: value }));
}
