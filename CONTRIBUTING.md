# Contributing to @kayzmann/react-native-image-cache

Thank you for your interest in contributing! 🎉

## Development Setup

1. Clone the repository:
```bash
git clone https://github.com/kayzmann/react-native-image-cache.git
cd react-native-image-cache
```

2. Install dependencies:
```bash
npm install
```

3. Build the package:
```bash
npm run build
```

## Project Structure

```
react-native-image-cache/
├── src/
│   ├── services/
│   │   └── imageCache.service.ts    # Core caching logic
│   ├── hooks/
│   │   └── useCachedImage.ts        # React hooks
│   ├── components/
│   │   ├── CachedImage.tsx          # Main component
│   │   └── ImageWithShimmer.tsx     # Shimmer effect
│   ├── types/
│   │   └── index.ts                 # TypeScript types
│   ├── presets/
│   │   └── index.ts                 # Configuration presets
│   └── index.ts                     # Main exports
├── examples/                         # Usage examples
├── dist/                            # Compiled output (git-ignored)
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

## Making Changes

1. Create a new branch:
```bash
git checkout -b feature/your-feature-name
```

2. Make your changes in the `src/` directory

3. Build and test:
```bash
npm run build
```

4. Test in a real React Native project:
```bash
# In this package directory
npm link

# In your test React Native project
npm link @kayzmann/react-native-image-cache
```

5. Commit your changes:
```bash
git add .
git commit -m "feat: your feature description"
```

6. Push and create a PR:
```bash
git push origin feature/your-feature-name
```

## Commit Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` - New features
- `fix:` - Bug fixes
- `docs:` - Documentation changes
- `refactor:` - Code refactoring
- `test:` - Adding tests
- `chore:` - Maintenance tasks

## Code Style

- Use TypeScript
- Follow existing code formatting
- Add JSDoc comments for public APIs
- Keep functions focused and small
- Add examples for new features

## Reporting Issues

When reporting issues, please include:

- React Native version
- Expo SDK version (if using Expo)
- Device/OS information
- Steps to reproduce
- Expected vs actual behavior
- Code snippet or minimal reproduction

## Questions?

Feel free to open a [GitHub Discussion](https://github.com/kayzmann/react-native-image-cache/discussions) or [Issue](https://github.com/kayzmann/react-native-image-cache/issues).

Thank you for contributing! 🙏
