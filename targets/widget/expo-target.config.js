/**
 * TapTurf's home and lock screen widgets (iPhone): My next game, Quick tools and the ones in more.swift (14 Dec 2026). Built by @bacons/apple-targets at
 * prebuild into its own target (in.tapturf.app.widget). The app writes the next game into the shared App Group
 * (src/lib/widgets.ts), and the widget reads it.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: 'widget',
  name: 'TapTurfWidgets',
  displayName: 'TapTurf',
  icon: '../../assets/images/icon.png',
  deploymentTarget: '17.0',
  colors: {
    $widgetBackground: '#03200F',
    $accent: '#A3F04B',
    ttInk: '#FFFFFF',
    ttDim: '#B9F2C8',
    ttGreen: '#A3F04B',
    ttTile: '#0B3A1E',
    ttBg: '#03200F',
    ttCream: '#F6F1E7',
    ttLilac: '#B5A2DC',
  },
  images: {
    tapturf: '../../assets/liveActivity/tapturf.png',
  },
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
