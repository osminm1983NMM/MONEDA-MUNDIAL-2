// Explicit local-only Android candidate configuration. The default app identity
// remains unchanged. Never use this variant to publish to the existing EAS project.
module.exports = ({config}) => {
  const plugins = [...(config.plugins || [])];
  if (!plugins.some(p => (Array.isArray(p) ? p[0] : p) === 'expo-secure-store'))
    plugins.push('expo-secure-store');
  const closure = process.env.MWD_ANDROID_VARIANT === 'closure-local';
  const offline = process.env.EXPO_PUBLIC_MWD_CLOSURE_OFFLINE === '1';
  if (closure !== offline)
    throw Error('CLOSURE_VARIANT_REQUIRES_MATCHING_OFFLINE_FLAG');
  if (!closure) return {...config, plugins};
  const {eas, ...extra} = config.extra || {};
  const {owner, ...rest} = config;
  return {
    ...rest,
    name: 'Moneda Mundial LAB Cierre',
    slug: 'moneda-mundial-lab-cierre',
    scheme: 'com.monedamundial.labclosure',
    android: {...config.android, package: 'com.monedamundial.labclosure', allowBackup: false,
      blockedPermissions: [...new Set([...(config.android?.blockedPermissions || []),
        'android.permission.INTERNET', 'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.SYSTEM_ALERT_WINDOW'])]},
    extra: {...extra, mwdVariant: 'closure-local'},
    plugins
  };
};
