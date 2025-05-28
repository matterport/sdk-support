const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');
const CopyPlugin = require('copy-webpack-plugin');

module.exports = {
  mode: 'development',
  entry: {
    app: './src/index.ts',
  },
  devtool: 'source-map',
  resolve: {
    extensions: ['.js', '.ts']
  },
  plugins: [
    new CleanWebpackPlugin(),
    new HtmlWebpackPlugin({
      title: 'Development',
      template: 'index.html',
      inject: true
    }),
    new CopyPlugin({
      patterns: [
        { from: path.resolve(__dirname, 'bundle'), to: 'bundle' },
      ],
    })
  ],
  module: {
    rules: [
      {
        test: /\.ts?$/,
        loader: 'ts-loader',
        exclude: [/node_modules/, /\.d\.ts$/],
        options: {
          transpileOnly: true
        }
      },
    ]
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    publicPath: '/', // Important for serving assets correctly
    filename: '.bundle.js',
  },
  devServer: {
    port: 8000
  }
};