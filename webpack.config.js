const Dotenv = require('dotenv-webpack');
const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');
const CopyPlugin = require('copy-webpack-plugin');

module.exports = {
  /**
   * Providing the mode configuration option tells webpack to use its built-in optimizations accordingly.
   * @see https://webpack.js.org/configuration/mode/
   */
  mode: 'development',
  entry: {
    app: './src/index.ts',
  },
  devtool: 'source-map',
  /**
   * Change how modules are resolved
   * @see https://webpack.js.org/configuration/resolve/
   */
  resolve: {
    extensions: ['.js', '.ts']
  },
  /**
   * Used to customize the webpack build process in a variety of ways.
   * @see https://webpack.js.org/configuration/plugins/
   */
  plugins: [
    // Storing configuration in the environment separate
    new Dotenv({
      path: '.env'
    }),
    // A webpack plugin to remove/clean your build folder(s) before building
    new CleanWebpackPlugin(),
    // Simplifies creation of HTML files to serve your bundles
    new HtmlWebpackPlugin({
      title: 'Development',
      template: 'index.html',
      inject: true
    }),
    // Third Party Plugin - Copies existing individual files or entire directories to the build directory.
    new CopyPlugin({
      patterns: [
        { from: path.resolve(__dirname, 'bundle'), to: 'bundle' },
      ],
    })
  ],
  /**
   * These options determine how the different types of modules within a project will be treated.
   * @see https://webpack.js.org/configuration/module/
   */
  module: {
    // https://webpack.js.org/configuration/module/#modulerules
    rules: [
      {
        test: /\.ts?$/, // Include all modules that pass test assertion. - https://webpack.js.org/configuration/module/#ruletest
        loader: 'ts-loader', // TODO : NEEDS UPDATE - https://webpack.js.org/configuration/module/#ruleloader
        exclude: [/node_modules/, /\.d\.ts$/], // Exclude all modules matching any of these conditions -  https://webpack.js.org/configuration/module/#ruleexclude
        options: { // TODO: NEEDS UPDATE - options
          transpileOnly: true
        }
      },
    ]
  },
  /**
   * How and where it should output your bundles, assets, and anything else you bundle or load with webpack.
   * @see https://webpack.js.org/configuration/output/
   */
  output: {
    path: path.resolve(__dirname, 'dist'),
    publicPath: '/', // Important for serving assets correctly
    filename: '.bundle.js',
  },
  /**
   * webpack-dev-server can be used to quickly develop an application.
   * @see https://webpack.js.org/configuration/dev-server/
   */
  devServer: {
    port: 3000,
    // Forward API calls to the backend so the client never needs the secret.
    proxy: [
      {
        context: ['/api'],
        target: 'http://localhost:3001',
      },
    ],
  }
};