/**
 * Tests for proxy configuration module
 *
 * This test suite validates all proxy configuration functionality including:
 * - Environment variable parsing
 * - Proxy URL validation
 * - NO_PROXY handling
 * - Proxy agent creation
 * - Error handling
 */

import {
  validateProxyUrl,
  parseNoProxy,
  shouldBypassProxy,
  getProxyConfig,
  createProxyAgent,
  validateProxyConfiguration,
  createProxyFetchOptions,
  fetchWithProxy,
  ProxyConfig,
  ProxyValidationResult
} from './proxy-config';

// Mock proxy-agent module
jest.mock('proxy-agent', () => ({
  ProxyAgent: jest.fn().mockImplementation(() => ({
    // Mock ProxyAgent instance
  }))
}));

const mockProxyAgent = require('proxy-agent').ProxyAgent;

describe('proxy-config', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Clear all environment variables
    delete process.env.HTTP_PROXY;
    delete process.env.http_proxy;
    delete process.env.HTTPS_PROXY;
    delete process.env.https_proxy;
    delete process.env.ALL_PROXY;
    delete process.env.all_proxy;
    delete process.env.NO_PROXY;
    delete process.env.no_proxy;
  });

  describe('validateProxyUrl', () => {
    it('should validate valid HTTP proxy URLs', () => {
      const result = validateProxyUrl('http://proxy.example.com:8080');

      expect(result.isValid).toBe(true);
      expect(result.proxyUrl).toBe('http://proxy.example.com:8080');
      expect(result.error).toBeUndefined();
    });

    it('should validate valid HTTPS proxy URLs', () => {
      const result = validateProxyUrl('https://secure-proxy.example.com:3128');

      expect(result.isValid).toBe(true);
      expect(result.proxyUrl).toBe('https://secure-proxy.example.com:3128');
      expect(result.error).toBeUndefined();
    });

    it('should validate valid SOCKS proxy URLs', () => {
      const result = validateProxyUrl('socks5://socks-proxy.example.com:1080');

      expect(result.isValid).toBe(true);
      expect(result.proxyUrl).toBe('socks5://socks-proxy.example.com:1080');
      expect(result.error).toBeUndefined();
    });

    it('should reject invalid URLs', () => {
      const result = validateProxyUrl('not-a-url');

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Invalid proxy URL format');
      expect(result.proxyUrl).toBeUndefined();
    });

    it('should reject unsupported protocols', () => {
      const result = validateProxyUrl('ftp://proxy.example.com:21');

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Unsupported proxy protocol: ftp:');
      expect(result.proxyUrl).toBeUndefined();
    });

    it('should reject URLs without hostname', () => {
      const result = validateProxyUrl('http://:8080');

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Invalid proxy URL format');
      expect(result.proxyUrl).toBeUndefined();
    });

    it('should reject empty strings', () => {
      const result = validateProxyUrl('');

      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Proxy URL must be a non-empty string');
      expect(result.proxyUrl).toBeUndefined();
    });

    it('should reject null or undefined', () => {
      const result1 = validateProxyUrl(null as any);
      const result2 = validateProxyUrl(undefined as any);

      expect(result1.isValid).toBe(false);
      expect(result1.error).toBe('Proxy URL must be a non-empty string');

      expect(result2.isValid).toBe(false);
      expect(result2.error).toBe('Proxy URL must be a non-empty string');
    });

    it('should accept URLs without ports (default ports will be used)', () => {
      const result = validateProxyUrl('http://proxy.example.com');

      expect(result.isValid).toBe(true);
      expect(result.proxyUrl).toBe('http://proxy.example.com');
      expect(result.error).toBeUndefined();
    });

    it('should reject URLs with invalid ports', () => {
      const result = validateProxyUrl('http://proxy.example.com:invalid');

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Invalid proxy URL format');
      expect(result.proxyUrl).toBeUndefined();
    });
  });

  describe('parseNoProxy', () => {
    it('should parse comma-separated domains', () => {
      const result = parseNoProxy('localhost,127.0.0.1,.example.com');

      expect(result).toEqual(['localhost', '127.0.0.1', '.example.com']);
    });

    it('should handle whitespace in entries', () => {
      const result = parseNoProxy(' localhost , 127.0.0.1 , .example.com ');

      expect(result).toEqual(['localhost', '127.0.0.1', '.example.com']);
    });

    it('should filter out empty entries', () => {
      const result = parseNoProxy('localhost,,127.0.0.1, ,.example.com');

      expect(result).toEqual(['localhost', '127.0.0.1', '.example.com']);
    });

    it('should return undefined for empty input', () => {
      expect(parseNoProxy('')).toBeUndefined();
      expect(parseNoProxy(undefined)).toBeUndefined();
      expect(parseNoProxy(null as any)).toBeUndefined();
    });

    it('should handle single domain', () => {
      const result = parseNoProxy('localhost');

      expect(result).toEqual(['localhost']);
    });
  });

  describe('shouldBypassProxy', () => {
    it('should bypass for exact domain matches', () => {
      const noProxyDomains = ['localhost', 'example.com'];

      expect(shouldBypassProxy('http://localhost:3000', noProxyDomains)).toBe(true);
      expect(shouldBypassProxy('https://example.com', noProxyDomains)).toBe(true);
    });

    it('should bypass for subdomain matches with leading dot', () => {
      const noProxyDomains = ['.example.com'];

      expect(shouldBypassProxy('https://api.example.com', noProxyDomains)).toBe(true);
      expect(shouldBypassProxy('https://sub.api.example.com', noProxyDomains)).toBe(true);
      expect(shouldBypassProxy('https://other.com', noProxyDomains)).toBe(false);
    });

    it('should bypass for wildcard matches', () => {
      const noProxyDomains = ['*.example.com'];

      expect(shouldBypassProxy('https://api.example.com', noProxyDomains)).toBe(true);
      expect(shouldBypassProxy('https://test.example.com', noProxyDomains)).toBe(true);
      expect(shouldBypassProxy('https://example.com', noProxyDomains)).toBe(true);
      expect(shouldBypassProxy('https://other.com', noProxyDomains)).toBe(false);
    });

    it('should handle case insensitive matching', () => {
      const noProxyDomains = ['LOCALHOST'];

      expect(shouldBypassProxy('http://localhost:3000', noProxyDomains)).toBe(true);
      expect(shouldBypassProxy('http://LOCALHOST:3000', noProxyDomains)).toBe(true);
    });

    it('should not bypass when no domains are provided', () => {
      expect(shouldBypassProxy('http://localhost:3000')).toBe(false);
      expect(shouldBypassProxy('http://localhost:3000', [])).toBe(false);
    });

    it('should handle invalid URLs gracefully', () => {
      const noProxyDomains = ['localhost'];

      expect(shouldBypassProxy('not-a-url', noProxyDomains)).toBe(false);
    });
  });

  describe('getProxyConfig', () => {
    it('should return no proxy configuration when no environment variables are set', () => {
      const config = getProxyConfig();

      expect(config.hasProxy).toBe(false);
      expect(config.httpProxy).toBeUndefined();
      expect(config.httpsProxy).toBeUndefined();
      expect(config.allProxy).toBeUndefined();
      expect(config.validationError).toBeUndefined();
    });

    it('should detect HTTP_PROXY environment variable', () => {
      process.env.HTTP_PROXY = 'http://proxy.example.com:8080';

      const config = getProxyConfig();

      expect(config.hasProxy).toBe(true);
      expect(config.httpProxy).toBe('http://proxy.example.com:8080');
      expect(config.validationError).toBeUndefined();
    });

    it('should detect HTTPS_PROXY environment variable', () => {
      process.env.HTTPS_PROXY = 'https://secure-proxy.example.com:3128';

      const config = getProxyConfig();

      expect(config.hasProxy).toBe(true);
      expect(config.httpsProxy).toBe('https://secure-proxy.example.com:3128');
      expect(config.validationError).toBeUndefined();
    });

    it('should detect ALL_PROXY environment variable', () => {
      process.env.ALL_PROXY = 'socks5://proxy.example.com:1080';

      const config = getProxyConfig();

      expect(config.hasProxy).toBe(true);
      expect(config.allProxy).toBe('socks5://proxy.example.com:1080');
      expect(config.validationError).toBeUndefined();
    });

    it('should handle lowercase environment variable names', () => {
      process.env.http_proxy = 'http://proxy.example.com:8080';

      const config = getProxyConfig();

      expect(config.hasProxy).toBe(true);
      expect(config.httpProxy).toBe('http://proxy.example.com:8080');
    });

    it('should include validation errors for invalid proxy URLs', () => {
      process.env.HTTP_PROXY = 'invalid-proxy-url';

      const config = getProxyConfig();

      expect(config.hasProxy).toBe(true);
      expect(config.httpProxy).toBe('invalid-proxy-url');
      expect(config.validationError).toContain('Proxy configuration error');
      expect(config.validationError).toContain('Invalid proxy URL format');
    });

    it('should parse NO_PROXY environment variable', () => {
      process.env.HTTP_PROXY = 'http://proxy.example.com:8080';
      process.env.NO_PROXY = 'localhost,127.0.0.1';

      const config = getProxyConfig();

      expect(config.hasProxy).toBe(true);
      expect(config.noProxy).toEqual(['localhost', '127.0.0.1']);
    });

    it('should prioritize uppercase over lowercase environment variables', () => {
      process.env.HTTP_PROXY = 'http://proxy-upper.example.com:8080';
      process.env.http_proxy = 'http://proxy-lower.example.com:8080';

      const config = getProxyConfig();

      expect(config.httpProxy).toBe('http://proxy-upper.example.com:8080');
    });
  });

  describe('createProxyAgent', () => {
    it('should return undefined when no proxy is configured', () => {
      const config = { hasProxy: false } as ProxyConfig;

      const agent = createProxyAgent('https://example.com', config);

      expect(agent).toBeUndefined();
    });

    it('should return ProxyAgent when proxy is configured', () => {
      const config = {
        hasProxy: true,
        httpProxy: 'http://proxy.example.com:8080'
      } as ProxyConfig;

      const agent = createProxyAgent('https://example.com', config);

      expect(agent).toBeDefined();
      expect(mockProxyAgent).toHaveBeenCalled();
    });

    it('should return undefined for URLs that should bypass proxy', () => {
      const config = {
        hasProxy: true,
        httpProxy: 'http://proxy.example.com:8080',
        noProxy: ['localhost']
      } as ProxyConfig;

      const agent = createProxyAgent('http://localhost:3000', config);

      expect(agent).toBeUndefined();
    });

    it('should throw error when proxy configuration has validation errors', () => {
      const config = {
        hasProxy: true,
        httpProxy: 'invalid-url',
        validationError: 'Invalid proxy URL'
      } as ProxyConfig;

      expect(() => createProxyAgent('https://example.com', config)).toThrow('Invalid proxy URL');
    });

    it('should use default config when none is provided', () => {
      process.env.HTTP_PROXY = 'http://proxy.example.com:8080';

      const agent = createProxyAgent('https://example.com');

      expect(agent).toBeDefined();
      expect(mockProxyAgent).toHaveBeenCalled();
    });

    it('should handle ProxyAgent creation errors', () => {
      const config = {
        hasProxy: true,
        httpProxy: 'http://proxy.example.com:8080'
      } as ProxyConfig;

      mockProxyAgent.mockImplementationOnce(() => {
        throw new Error('ProxyAgent creation failed');
      });

      expect(() => createProxyAgent('https://example.com', config))
        .toThrow('Failed to create proxy agent: ProxyAgent creation failed');
    });
  });

  describe('validateProxyConfiguration', () => {
    it('should resolve when no proxy is configured', async () => {
      await expect(validateProxyConfiguration()).resolves.toBeUndefined();
    });

    it('should resolve when proxy configuration is valid', async () => {
      process.env.HTTP_PROXY = 'http://proxy.example.com:8080';

      await expect(validateProxyConfiguration()).resolves.toBeUndefined();
    });

    it('should reject when proxy configuration has validation errors', async () => {
      process.env.HTTP_PROXY = 'invalid-proxy-url';

      await expect(validateProxyConfiguration()).rejects.toThrow('Proxy configuration error');
    });

    it('should reject when ProxyAgent creation fails', async () => {
      process.env.HTTP_PROXY = 'http://proxy.example.com:8080';

      mockProxyAgent.mockImplementationOnce(() => {
        throw new Error('ProxyAgent test failed');
      });

      await expect(validateProxyConfiguration()).rejects.toThrow('Proxy configuration test failed');
    });
  });

  describe('createProxyFetchOptions', () => {
    it('should return base options when no proxy is configured', () => {
      const baseOptions = { headers: { 'Content-Type': 'application/json' } };
      const config = { hasProxy: false } as ProxyConfig;

      const result = createProxyFetchOptions('https://example.com', baseOptions, config);

      expect(result).toEqual({
        ...baseOptions,
        agent: undefined
      });
    });

    it('should enhance options with proxy agent when proxy is configured', () => {
      const baseOptions = { headers: { 'Content-Type': 'application/json' } };
      const config = {
        hasProxy: true,
        httpProxy: 'http://proxy.example.com:8080'
      } as ProxyConfig;

      const result = createProxyFetchOptions('https://example.com', baseOptions, config);

      expect(result).toEqual({
        ...baseOptions,
        agent: expect.any(Object)
      });
      expect(mockProxyAgent).toHaveBeenCalled();
    });

    it('should not add agent for URLs that should bypass proxy', () => {
      const baseOptions = { headers: { 'Content-Type': 'application/json' } };
      const config = {
        hasProxy: true,
        httpProxy: 'http://proxy.example.com:8080',
        noProxy: ['localhost']
      } as ProxyConfig;

      const result = createProxyFetchOptions('http://localhost:3000', baseOptions, config);

      expect(result).toEqual({
        ...baseOptions,
        agent: undefined
      });
    });

    it('should use default options when none are provided', () => {
      process.env.HTTP_PROXY = 'http://proxy.example.com:8080';

      const result = createProxyFetchOptions('https://example.com');

      expect(result).toEqual({
        agent: expect.any(Object)
      });
      expect(mockProxyAgent).toHaveBeenCalled();
    });

    it('should preserve existing options while adding agent', () => {
      const baseOptions = {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token' },
        body: JSON.stringify({ data: 'test' })
      };
      const config = {
        hasProxy: true,
        httpProxy: 'http://proxy.example.com:8080'
      } as ProxyConfig;

      const result = createProxyFetchOptions('https://api.example.com', baseOptions, config);

      expect(result).toEqual({
        ...baseOptions,
        agent: expect.any(Object)
      });
    });
  });

  describe('fetchWithProxy', () => {
    it('should call fetch with proxy options when proxy is configured', async () => {
      const baseOptions = { headers: { 'Content-Type': 'application/json' } };
      const config = {
        hasProxy: true,
        httpProxy: 'http://proxy.example.com:8080'
      } as ProxyConfig;

      const mockResponse = { ok: true, status: 200 };
      global.fetch = jest.fn().mockResolvedValueOnce(mockResponse);

      const result = await fetchWithProxy('https://example.com', baseOptions, config);

      expect(global.fetch).toHaveBeenCalledWith(
        'https://example.com',
        expect.objectContaining({
          headers: baseOptions.headers,
          agent: expect.any(Object)
        })
      );
      expect(result).toEqual(mockResponse);
    });

    it('should call fetch with base options when no proxy is configured', async () => {
      const baseOptions = { headers: { 'Content-Type': 'application/json' } };
      const config = { hasProxy: false } as ProxyConfig;

      const mockResponse = { ok: true, status: 200 };
      global.fetch = jest.fn().mockResolvedValueOnce(mockResponse);

      const result = await fetchWithProxy('https://example.com', baseOptions, config);

      expect(global.fetch).toHaveBeenCalledWith(
        'https://example.com',
        expect.objectContaining({
          headers: baseOptions.headers,
          agent: undefined
        })
      );
      expect(result).toEqual(mockResponse);
    });

    it('should handle fetch errors', async () => {
      const baseOptions = { headers: { 'Content-Type': 'application/json' } };
      const config = { hasProxy: false } as ProxyConfig;

      const fetchError = new Error('Network error');
      global.fetch = jest.fn().mockRejectedValueOnce(fetchError);

      await expect(fetchWithProxy('https://example.com', baseOptions, config))
        .rejects.toThrow('Network error');
    });
  });
});