const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.nodeModulesPaths = [
  path.join(__dirname, 'node_modules'),
  ...(config.resolver.nodeModulesPaths || []),
];

config.resolver.resolveRequest = (context, name, platform) => {
  if (name === 'react' || name.startsWith('react/') || name === 'react-dom' || name.startsWith('react-dom/')) {
    return context.resolveRequest(context, require.resolve(name, { paths: [__dirname] }), platform);
  }
  return context.resolveRequest(context, name, platform);
};

module.exports = config;
