export function shouldCloseLightboxOnBackdrop(isMobile = false) {
  return !isMobile
}

export function getNextLightboxControlsVisibility(isVisible = true) {
  return !isVisible
}
