module.exports = {
  preset: '@react-native/jest-preset',
  modulePathIgnorePatterns: [
    '<rootDir>/example/node_modules',
    '<rootDir>/lib/',
  ],
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/example/',
    '/__tests__/helpers/',
  ],
  // fast-check and pure-rand ship ES modules only
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|fast-check|pure-rand)/)',
  ],
  setupFiles: ['<rootDir>/src/jestSetup/jest.setup.ts'],
};
