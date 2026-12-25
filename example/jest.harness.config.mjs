const config = {
  preset: 'react-native-harness',
  testMatch:
    process.env.HARNESS_OBSERVATIONS === 'true'
      ? ['<rootDir>/__tests__/inatvision.observations.harness.ts']
      : [
          '<rootDir>/__tests__/**/*.harness.{js,jsx,ts,tsx}',
          // Needs photos that example/scripts/test-observations.js downloads
          '!**/inatvision.observations.harness.ts',
        ],
};

export default config;
