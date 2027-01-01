'use strict';
// Constants of the plugin system. The numbers are the ones in Docs/Plugins.md.
const KiB = 1024, MiB = 1024 * KiB;
module.exports = {
  REGISTRY_URL: 'https://agentterm.github.io/agentterm-plugins/index.json',
  APP_VERSION: require('../../package.json').version,
  MANIFEST_NAME: 'agentterm-plugin.json',
  PACKAGE_NAME: 'agentterm-plugin.tgz',
  DOWNLOAD_HOSTS: ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'],
  MANIFEST_BYTES: 256 * KiB,
  ARCHIVE_BYTES: 20 * MiB,
  UNPACKED_BYTES: 64 * MiB,
  ARCHIVE_ENTRIES: 2000,
  FILE_BYTES: 16 * MiB,
  STORAGE_BYTES: MiB,
  MESSAGE_BYTES: 256 * KiB,
  NETWORK_HOSTS: 8,
  NOTIFICATIONS_PER_MINUTE: 6,
  CALL_TIMEOUT: 10000,
  HOST_RESTARTS: 3,
  HOST_RESTART_WINDOW: 5 * 60 * 1000
};
