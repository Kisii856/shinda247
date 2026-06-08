# Frontend Component Guide

This document outlines the patterns and conventions used in the Shinda 24/7 frontend application.

## Component Structure

### Directory Organization

```
src/
├── components/           # Reusable UI components
│   ├── ui/              # Base UI components (Radix UI based)
│   ├── auth/            # Authentication-related components
│   ├── ErrorBoundary.tsx # Error boundary wrapper
│   └── ...
├── contexts/            # React contexts for global state
├── hooks/               # Custom hooks
├── lib/                 # Utilities and helpers
├── pages/               # Page components (routes)
└── __tests__/           # Test files
```

## Component Patterns

### Functional Components

All components should be functional components using React hooks.

```typescript
import React from 'react';

interface MyComponentProps {
  title: string;
  onAction?: () => void;
}

/**
 * Brief description of what this component does.
 */
export function MyComponent({ title, onAction }: MyComponentProps) {
  return (
    <div>
      <h2>{title}</h2>
      {onAction && <button onClick={onAction}>Action</button>}
    </div>
  );
}
```

## Styling

### Tailwind CSS

- Use Tailwind classes for all styling
- Use the `cn()` utility function for conditional classes
- Keep utility classes organized and readable

```typescript
import { cn } from '@/lib/utils';

export function Button({ variant, className, ...props }) {
  return (
    <button
      className={cn(
        'px-4 py-2 rounded font-medium',
        variant === 'primary' && 'bg-blue-500 text-white',
        className
      )}
      {...props}
    />
  );
}
```

## Custom Hooks

### Available Hooks

- **useApi** - API calls with auth & error handling
- **useDebounce** - Debounce values for search/auto-save
- **useLocalStorage** - Persistent state management
- **usePagination** - Pagination logic helper

### Hook Documentation

```typescript
/**
 * Custom hook for making API calls with automatic error handling.
 */
export function useApi(options?: UseApiOptions) {
  // implementation
}
```

## Error Handling

### Error Boundary

Wrap the entire app with `ErrorBoundary`:

```typescript
<ErrorBoundary>
  <App />
</ErrorBoundary>
```

### API Error Handling

Use the `useApi` hook:

```typescript
const { request } = useApi();
const { data, error } = await request('/api/endpoint');

if (error) {
  console.error('Failed to fetch:', error.message);
}
```

## Testing

### Test File Location

- Place test files in `__tests__` directory
- Name test files with `.test.ts` or `.test.tsx` suffix

### Example Test

```typescript
import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useMyHook } from '@/hooks/useMyHook';

describe('useMyHook', () => {
  it('should return initial value', () => {
    const { result } = renderHook(() => useMyHook('initial'));
    expect(result.current).toBe('initial');
  });
});
```

## Best Practices

1. **Keep Components Small** - Single responsibility principle
2. **Type Safety** - Always use TypeScript interfaces for props
3. **Documentation** - Include JSDoc comments for complex components
4. **Testing** - Aim for high test coverage of critical paths
5. **Accessibility** - Include ARIA labels and semantic HTML
6. **Error Handling** - Handle errors gracefully with user feedback
7. **Consistency** - Follow established patterns and conventions
8. **Code Organization** - Group related files together

## Common Utilities

### formatCurrency()

```typescript
import { formatCurrency } from '@/lib/utils';

formatCurrency(1234.56) // '$1,234.56'
```

### cn() - Merge Classes

```typescript
import { cn } from '@/lib/utils';

className={cn(
  'base-class',
  isActive && 'active-class',
  customClassName
)}
```

## Resources

- [React Documentation](https://react.dev)
- [Tailwind CSS Documentation](https://tailwindcss.com)
- [Radix UI Documentation](https://www.radix-ui.com)
- [TanStack Query Documentation](https://tanstack.com/query)
- [Testing Library Documentation](https://testing-library.com)
