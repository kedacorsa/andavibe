import { ERROR_STATUS } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';
import { errorText } from './errors';
import { messages } from './messages';

describe('messages', () => {
  it('has a text for every error code of the API, plus the network failure', () => {
    expect(Object.keys(messages.errors).sort()).toEqual(
      [...Object.keys(ERROR_STATUS), 'network'].sort(),
    );
  });

  it('never leaves a text empty', () => {
    const empty = JSON.stringify(messages).match(/":\s*""/g);

    expect(empty).toBeNull();
  });
});

describe('errorText', () => {
  it('shows the panel text for the code, never the API message', () => {
    expect(errorText({ code: 'forbidden', message: 'No tienes permiso para esta acción' })).toBe(
      messages.errors.forbidden,
    );
  });

  it('falls back to the generic text for anything it does not know', () => {
    expect(errorText({ code: 'something_new' })).toBe(messages.errors.internal_error);
    expect(errorText(new TypeError('boom'))).toBe(messages.errors.internal_error);
  });
});
