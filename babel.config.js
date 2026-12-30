// An explicit config so Expo runs Babel (and with it the worklets plugin that
// Reanimated and Skia gestures need) on every file. Without one, SDK 58's
// native transformer skipped the plugin and worklets failed at startup.
module.exports = function (api) {
  api.cache(true);
  return { presets: ["babel-preset-expo"] };
};
