// Explicit local-only Android candidate configuration. The default app identity
// remains unchanged. Never use this variant to publish to the existing EAS project.
module.exports = ({config}) => {
  const plugins = [...(config.plugins || [])];
  if (!plugins.some(p => (Array.isArray(p) ? p[0] : p) === 'expo-secure-store'))
    plugins.push('expo-secure-store');
  if (process.env.MWD_ANDROID_VARIANT !== 'closure-local')
    return {...config, plugins};
  const {eas, ...extra} = config.extra || {};
  const {owner, ...rest} = config;
  return {
    ...rest,
    name: 'Moneda Mundial LAB Cierre',
    slug: 'moneda-mundial-lab-cierre',
    scheme: 'com.monedamundial.labclosure',
    android: {...config.android, package: 'com.monedamundial.labclosure'},
    extra: {...extra, mwdVariant: 'closure-local'},
    plugins
  };
};
