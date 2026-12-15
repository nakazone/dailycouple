import { describe, expect, it } from 'vitest';
import { parseOAuthReturn } from '../src/lib/oauthReturn';

describe('parseOAuthReturn', () => {
  it('lê o token devolvido pela API', () => {
    expect(parseOAuthReturn('dailycouple://oauth?token=abcdefghijklmnop1234')).toEqual({ token: 'abcdefghijklmnop1234' });
    expect(parseOAuthReturn('exp://192.168.0.2:8081/--/oauth?token=abcdefghijklmnop1234')).toEqual({ token: 'abcdefghijklmnop1234' });
  });
  it('lê erros e ignora lixo', () => {
    expect(parseOAuthReturn('dailycouple://oauth?error=access_denied')).toEqual({ error: 'access_denied' });
    expect(parseOAuthReturn('dailycouple://oauth')).toBeNull();
    expect(parseOAuthReturn('dailycouple://oauth?token=<script>')).toBeNull();
  });
});
