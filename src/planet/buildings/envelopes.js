// Model bounds and entrance zones in each landmark's local tangent frame.
// Trail endpoints and landmark directions live separately in the landscape layout.
export const landmarkEnvelopes = {
  library: {
    width: 1.04, depth: 0.87, height: 1.11,
    entrance: { halfWidth: 0.34, near: 0.44, far: 0.83, depth: 0.365, height: 0.34 },
  },
  workshop: {
    width: 1.54, depth: 1.49, height: 1.40,
    entrance: { halfWidth: 0.31, near: 0.42, far: 0.88, depth: 0.351, height: 0.27 },
  },
  pavilion: {
    width: 1.58, depth: 1.58, height: 1.13,
    entrance: { halfWidth: 0.25, near: 0.61, far: 0.98, depth: 0.49, height: 0.22 },
  },
  postbox: {
    width: 0.57, depth: 0.65, height: 1.13, reachDistance: 0.59, focusHeight: 0.60,
  },
};
