const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Expo Config Plugin to remove legacy `jcenter()` repository calls 
 * from unmaintained third-party Android module build.gradle files.
 * This fixes Gradle 9.x build failures on EAS Build (Expo SDK 57).
 */
module.exports = function withFixSmsAndroid(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const targetGradleFiles = [
        path.join(projectRoot, 'node_modules', 'react-native-get-sms-android', 'android', 'build.gradle'),
        path.join(projectRoot, 'node_modules', 'react-native-sms-listener', 'android', 'build.gradle')
      ];

      for (const filePath of targetGradleFiles) {
        if (fs.existsSync(filePath)) {
          let content = fs.readFileSync(filePath, 'utf8');
          if (content.includes('jcenter()')) {
            content = content.replace(/jcenter\(\)/g, 'mavenCentral()');
            fs.writeFileSync(filePath, content, 'utf8');
            console.log(`[withFixSmsAndroid] Patched legacy jcenter() in ${filePath}`);
          }
        }
      }

      return config;
    },
  ]);
};
