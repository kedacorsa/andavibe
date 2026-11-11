import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { messages } from '../../lib/messages';
import { LoginForm } from './login-form';
import { VerifyForm } from './verify-form';

const noop = () => undefined;

describe('LoginForm', () => {
  it('asks for email and password with labels, and starts with the button off', () => {
    const html = renderToStaticMarkup(<LoginForm onSubmit={noop} busy={false} error={null} />);

    expect(html).toContain(messages.login.title);
    expect(html).toContain(`<label for="email"`);
    expect(html).toContain(`type="password"`);
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toMatch(/<button[^>]* disabled=""/);
    expect(html).not.toContain('role="alert"');
  });

  it('shows the error state and the busy state', () => {
    const html = renderToStaticMarkup(
      <LoginForm onSubmit={noop} busy error={messages.login.wrongCredentials} />,
    );

    expect(html).toContain(`role="alert"`);
    expect(html).toContain(messages.login.wrongCredentials);
    expect(html).toContain(messages.login.submitting);
  });
});

describe('VerifyForm', () => {
  it('asks only for the six-digit code once the account has two-factor', () => {
    const html = renderToStaticMarkup(
      <VerifyForm onSubmit={noop} busy={false} error={null} setup={null} />,
    );

    expect(html).toContain(messages.verify.title);
    expect(html).toMatch(/autocomplete="one-time-code"/i);
    expect(html).toMatch(/maxlength="6"/i);
    expect(html).not.toContain('<img');
  });

  it('shows the QR and the key to type by hand on first use', () => {
    const html = renderToStaticMarkup(
      <VerifyForm
        onSubmit={noop}
        busy={false}
        error={null}
        setup={{ qr: 'data:image/png;base64,AAAA', secret: 'ABCDEFGH' }}
      />,
    );

    expect(html).toContain(messages.verify.setupTitle);
    expect(html).toContain('src="data:image/png;base64,AAAA"');
    expect(html).toContain(`alt="${messages.verify.setupQrAlt}"`);
    expect(html).toContain('ABCDEFGH');
  });

  it('shows the refused code text', () => {
    const html = renderToStaticMarkup(
      <VerifyForm onSubmit={noop} busy={false} error={messages.verify.invalidCode} setup={null} />,
    );

    expect(html).toContain(messages.verify.invalidCode);
  });
});
