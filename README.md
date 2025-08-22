# Matterport Developer Support Examples

A place for the Matterport Support Team for SDK to share example code for customer use cases

A Monorepo with Vite / React / Typescript

## Setup Guide.

1. yarn install
2. cp .sdk_examples.config.example.json .sdk_examples.config.json
3. Add your SDK Key to the config file

## Examples

### Hello World

This example bootstraps the WebComponent within a React Application.

```
pnpm --filter hello-world dev
```

### 3D Tags

This example replaces Tags with 3D Spheres and provides resources for using strongly typed Scene Components.

```
pnpm --filter 3d-tags dev
```

## License

The example code in this repository is released under the MIT license. For the license for the Showcase SDK itself, please see [these terms](https://matterport.com/legal/platform-subscription-agreement).
