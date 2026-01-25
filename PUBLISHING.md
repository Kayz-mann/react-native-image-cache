# Publishing Guide

Steps to publish `@kayzmann/react-native-image-cache` to npm.

## Prerequisites

1. **npm account**: Create one at [npmjs.com](https://www.npmjs.com/signup)
2. **npm login**: Run `npm login` and enter your credentials
3. **Scoped package access**: Ensure you can publish `@kayzmann` scoped packages

## Pre-publish Checklist

- [ ] All code is committed to git
- [ ] README.md is complete and accurate
- [ ] package.json version is correct
- [ ] LICENSE file is included
- [ ] Build succeeds without errors
- [ ] No sensitive information in code

## Publishing Steps

### 1. Build the Package

```bash
npm run build
```

This compiles TypeScript to JavaScript in the `dist/` directory.

### 2. Test Locally (Optional but Recommended)

```bash
# In this package directory
npm link

# In your test React Native project
npm link @kayzmann/react-native-image-cache

# Test that everything works
# Then unlink when done:
npm unlink @kayzmann/react-native-image-cache
```

### 3. Publish to npm

For the first publish:

```bash
npm publish --access public
```

For subsequent updates:

```bash
# Update version in package.json first (e.g., 1.0.0 -> 1.0.1)
npm version patch  # or minor, or major

# Then publish
npm publish
```

### 4. Verify Publication

Visit: https://www.npmjs.com/package/@kayzmann/react-native-image-cache

## Version Bumping

```bash
npm version patch   # 1.0.0 -> 1.0.1 (bug fixes)
npm version minor   # 1.0.0 -> 1.1.0 (new features, backwards compatible)
npm version major   # 1.0.0 -> 2.0.0 (breaking changes)
```

## GitHub Release (Recommended)

After publishing to npm, create a GitHub release:

1. Go to: https://github.com/kayzmann/react-native-image-cache/releases/new
2. Tag: `v1.0.0` (match package.json version)
3. Title: `v1.0.0 - Initial Release`
4. Description: Changelog/release notes
5. Publish release

## Troubleshooting

### "You do not have permission to publish"

Make sure you're logged in:
```bash
npm whoami
# Should show your npm username
```

### "Package name too similar to existing packages"

The package name `@kayzmann/react-native-image-cache` should be unique since it's scoped to `@kayzmann`.

### Build errors

Check that all dependencies are installed:
```bash
npm install
```

## Post-publish

1. Update README badges with actual npm version
2. Share on social media / React Native communities
3. Submit to React Native directory (if applicable)
4. Monitor GitHub issues for feedback

## Unpublishing (Use Carefully!)

**Warning**: Unpublishing can break projects depending on your package.

```bash
# Unpublish specific version (within 72 hours of publish)
npm unpublish @kayzmann/react-native-image-cache@1.0.0

# Deprecate instead (preferred)
npm deprecate @kayzmann/react-native-image-cache@1.0.0 "Use version 1.0.1 instead"
```

## Questions?

Check npm documentation: https://docs.npmjs.com/packages-and-modules/contributing-packages-to-the-registry
