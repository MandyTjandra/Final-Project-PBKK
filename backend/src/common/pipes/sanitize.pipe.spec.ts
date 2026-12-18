import { describe, expect, it } from '@jest/globals';
import { SanitizePipe } from './sanitize.pipe.js';

describe('SanitizePipe (Unit Tests)', () => {
  const pipe = new SanitizePipe();

  it('should strip script tags and HTML tags while keeping plain text and math symbols', () => {
    const input = {
      title: '  <b>V60 Recipe</b> <script>alert("xss")</script>  ',
      description: 'Keep temp < 95 and brew > 2m cleanly',
      password: '<script>Keep!Pass1</script>',
    };

    const output = pipe.transform(input) as Record<string, string>;
    expect(output.title).toBe('V60 Recipe');
    expect(output.description).toBe('Keep temp < 95 and brew > 2m cleanly');
    expect(output.password).toBe('<script>Keep!Pass1</script>');
  });

  it('should reject javascript: URLs on URL fields while keeping safe URLs', () => {
    const unsafe = pipe.transform({ imageUrl: 'javascript:alert(1)' }) as Record<string, string>;
    const safe = pipe.transform({ imageUrl: ' https://example.com/bean.jpg ' }) as Record<string, string>;

    expect(unsafe.imageUrl).toBe('');
    expect(safe.imageUrl).toBe('https://example.com/bean.jpg');
  });
});
