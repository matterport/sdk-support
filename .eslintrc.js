module.exports = {
  extends: [
    '@mp/webgl',
  ],
  parserOptions: {
    tsconfigRootDir: __dirname,
    project: 'tsconfig.eslint.json',
  },
  plugins: [
    "matterport"
  ]
};
