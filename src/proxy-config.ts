/**
 * Proxy configuration module that provides pure functions for proxy management.
 *
 * This module handles automatic proxy detection from environment variables
 * and provides proxy agent instances for HTTP requests. It follows functional
 * programming principles with pure functions and immutable data structures.
 *
 * Environment variables supported:
 * - HTTP_PROXY: Proxy server for HTTP requests
 * - HTTPS_PROXY: Proxy server for HTTPS requests
 * - ALL_PROXY: Proxy server for all requests
 * - NO_PROXY: Comma-separated list of domains to bypass proxy
 *
 * Based on proxy-agent library (https://www.npmjs.com/package/proxy-agent)
 * which automatically detects proxy settings from environment variables.
 */

import { ProxyAgent } from 'proxy-agent';

/**
 * Result type for proxy validation operations
 */
export type ProxyValidationResult = {
  readonly isValid: boolean;
  readonly error?: string;
  readonly proxyUrl?: string;
};

/**
 * Proxy configuration object containing proxy settings
 */
export type ProxyConfig = {
  readonly hasProxy: boolean;
  readonly httpProxy?: string;
  readonly httpsProxy?: string;
  readonly allProxy?: string;
  readonly noProxy?: string[];
  readonly validationError?: string;
};

/**
 * Validates a proxy URL format
 *
 * @param url - The proxy URL to validate
 * @returns ProxyValidationResult indicating if the URL is valid
 *
 * @example
 * ```typescript
 * const result = validateProxyUrl('http://proxy.example.com:8080');
 * console.log(result.isValid); // true
 * console.log(result.proxyUrl); // 'http://proxy.example.com:8080'
 * ```
 */
export const validateProxyUrl = (url: string): ProxyValidationResult => {
  if (!url || typeof url !== 'string') {
    return {
      isValid: false,
      error: 'Proxy URL must be a non-empty string'
    };
  }

  try {
    // Basic URL format validation
    const urlObj = new URL(url);

    // Check for supported protocols
    const supportedProtocols = ['http:', 'https:', 'socks4:', 'socks5:'];
    if (!supportedProtocols.includes(urlObj.protocol)) {
      return {
        isValid: false,
        error: `Unsupported proxy protocol: ${urlObj.protocol}. Supported protocols: ${supportedProtocols.join(', ')}`
      };
    }

    // Check for hostname
    if (!urlObj.hostname || urlObj.hostname.trim() === '') {
      return {
        isValid: false,
        error: 'Proxy URL must contain a valid hostname'
      };
    }

    // Check for port (optional, proxy-agent will use defaults)
    if (urlObj.port && isNaN(parseInt(urlObj.port))) {
      return {
        isValid: false,
        error: 'Proxy URL must contain a valid port number'
      };
    }

    return {
      isValid: true,
      proxyUrl: url
    };
  } catch (error) {
    return {
      isValid: false,
      error: `Invalid proxy URL format: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
};

/**
 * Parses NO_PROXY environment variable into an array of domains
 *
 * @param noProxyValue - The NO_PROXY environment variable value
 * @returns Array of domains to bypass proxy, or undefined if not set
 *
 * @example
 * ```typescript
 * const domains = parseNoProxy('localhost,127.0.0.1,.example.com');
 * console.log(domains); // ['localhost', '127.0.0.1', '.example.com']
 * ```
 */
export const parseNoProxy = (noProxyValue?: string): string[] | undefined => {
  if (!noProxyValue || typeof noProxyValue !== 'string') {
    return undefined;
  }

  return noProxyValue
    .split(',')
    .map(domain => domain.trim())
    .filter(domain => domain.length > 0);
};

/**
 * Checks if an IP address matches a CIDR range
 *
 * @param ip - The IP address to check
 * @param cidr - The CIDR range (e.g., "192.168.0.0/16")
 * @returns True if the IP matches the CIDR range
 */
const isIpInCidr = (ip: string, cidr: string): boolean => {
  try {
    const [network, prefixLength] = cidr.split('/');
    const prefix = parseInt(prefixLength, 10);

    if (isNaN(prefix) || prefix < 0 || prefix > 32) {
      return false;
    }

    // Convert IP to 32-bit number
    const ipToNumber = (ipStr: string): number => {
      return ipStr.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0;
    };

    const ipNum = ipToNumber(ip);
    const networkNum = ipToNumber(network);
    const mask = (0xFFFFFFFF << (32 - prefix)) >>> 0;

    return (ipNum & mask) === (networkNum & mask);
  } catch {
    return false;
  }
};

/**
 * Checks if a hostname is an IP address
 *
 * @param hostname - The hostname to check
 * @returns True if the hostname is an IP address
 */
const isIpAddress = (hostname: string): boolean => {
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
  return ipv4Regex.test(hostname);
};

/**
 * Checks if a URL should bypass proxy based on NO_PROXY configuration
 *
 * @param url - The target URL to check
 * @param noProxyDomains - Array of domains to bypass proxy
 * @returns True if the URL should bypass proxy
 *
 * @example
 * ```typescript
 * const shouldBypass = shouldBypassProxy(
 *   'http://localhost:3000',
 *   ['localhost', '127.0.0.1']
 * );
 * console.log(shouldBypass); // true
 * ```
 */
export const shouldBypassProxy = (url: string, noProxyDomains?: string[]): boolean => {
  if (!noProxyDomains || noProxyDomains.length === 0) {
    return false;
  }

  try {
    const targetUrl = new URL(url);
    const hostname = targetUrl.hostname.toLowerCase();

    return noProxyDomains.some(domain => {
      const lowerDomain = domain.toLowerCase();

      // Exact match
      if (hostname === lowerDomain) {
        return true;
      }

      // Subdomain match (if domain starts with dot)
      if (lowerDomain.startsWith('.') && hostname.endsWith(lowerDomain)) {
        return true;
      }

      // Wildcard match (basic support for *.domain.com)
      if (lowerDomain.startsWith('*.') && hostname.endsWith(lowerDomain.substring(1))) {
        return true;
      }

      // Exact match for wildcard domain (e.g., *.example.com should match example.com)
      if (lowerDomain.startsWith('*.') && hostname === lowerDomain.substring(2)) {
        return true;
      }

      // CIDR range matching for IP addresses
      if (isIpAddress(hostname) && lowerDomain.includes('/')) {
        return isIpInCidr(hostname, lowerDomain);
      }

      return false;
    });
  } catch (error) {
    // If URL parsing fails, don't bypass proxy
    return false;
  }
};

/**
 * Reads proxy configuration from environment variables
 *
 * @returns ProxyConfig object with current proxy settings
 *
 * @example
 * ```typescript
 * const config = getProxyConfig();
 * console.log(config.hasProxy); // true if any proxy is configured
 * console.log(config.httpProxy); // HTTP_PROXY value if set
 * ```
 */
export const getProxyConfig = (): ProxyConfig => {
  const httpProxy = process.env.HTTP_PROXY || process.env.http_proxy;
  const httpsProxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const allProxy = process.env.ALL_PROXY || process.env.all_proxy;
  const noProxy = process.env.NO_PROXY || process.env.no_proxy;

  // Determine if any proxy is configured
  const hasProxy = !!(httpProxy || httpsProxy || allProxy);

  if (!hasProxy) {
    return {
      hasProxy: false,
      noProxy: parseNoProxy(noProxy)
    };
  }

  // Validate proxy URLs
  const validations: ProxyValidationResult[] = [];

  if (httpProxy) validations.push(validateProxyUrl(httpProxy));
  if (httpsProxy) validations.push(validateProxyUrl(httpsProxy));
  if (allProxy) validations.push(validateProxyUrl(allProxy));

  // Check for validation errors
  const errors = validations
    .filter(result => !result.isValid)
    .map(result => result.error);

  if (errors.length > 0) {
    return {
      hasProxy: true,
      httpProxy,
      httpsProxy,
      allProxy,
      noProxy: parseNoProxy(noProxy),
      validationError: `Proxy configuration error: ${errors.join('; ')}`
    };
  }

  return {
    hasProxy: true,
    httpProxy,
    httpsProxy,
    allProxy,
    noProxy: parseNoProxy(noProxy)
  };
};

/**
 * Creates a ProxyAgent instance for the given URL if proxy is configured
 *
 * @param targetUrl - The URL that will be requested
 * @param config - Proxy configuration object
 * @returns ProxyAgent instance if proxy is configured and valid, undefined otherwise
 *
 * @example
 * ```typescript
 * const config = getProxyConfig();
 * const agent = createProxyAgent('https://api.example.com', config);
 * if (agent) {
 *   // Use agent with fetch
 *   const response = await fetch(url, { agent });
 * }
 * ```
 */
export const createProxyAgent = (targetUrl: string, config?: ProxyConfig): ProxyAgent | undefined => {
  const proxyConfig = config || getProxyConfig();

  // Check if proxy is configured
  if (!proxyConfig.hasProxy) {
    return undefined;
  }

  // Check for validation errors
  if (proxyConfig.validationError) {
    throw new Error(proxyConfig.validationError);
  }

  // Check if URL should bypass proxy
  if (shouldBypassProxy(targetUrl, proxyConfig.noProxy)) {
    return undefined;
  }

  try {
    // Create and return ProxyAgent
    // proxy-agent automatically detects and uses the appropriate proxy
    // based on environment variables and target URL protocol
    return new ProxyAgent();
  } catch (error) {
    throw new Error(`Failed to create proxy agent: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

/**
 * Validates proxy configuration at startup
 *
 * @returns Promise that resolves if proxy configuration is valid, rejects otherwise
 *
 * @example
 * ```typescript
 * try {
 *   await validateProxyConfiguration();
 *   console.log('Proxy configuration is valid');
 * } catch (error) {
 *   console.error('Proxy configuration error:', error);
 * }
 * ```
 */
export const validateProxyConfiguration = async (): Promise<void> => {
  const config = getProxyConfig();

  if (config.validationError) {
    throw new Error(config.validationError);
  }

  if (config.hasProxy) {
    // Test proxy agent creation
    try {
      const testAgent = createProxyAgent('https://www.example.com', config);
      // If agent creation succeeds, configuration is valid
      // Note: We don't test actual connectivity here to avoid startup delays
    } catch (error) {
      throw new Error(`Proxy configuration test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
};

/**
 * Fetch options enhanced with proxy support
 */
export type ProxyFetchOptions = RequestInit & {
  agent?: ProxyAgent;
};

/**
 * Creates fetch options with proxy configuration
 *
 * @param targetUrl - The URL that will be requested
 * @param baseOptions - Base fetch options without proxy
 * @param config - Proxy configuration object
 * @returns Enhanced fetch options with proxy agent if applicable
 *
 * @example
 * ```typescript
 * const options = createProxyFetchOptions(
 *   'https://api.example.com',
 *   { headers: { 'Content-Type': 'application/json' } }
 * );
 * // options.agent will be set if proxy is configured
 * const response = await fetch(url, options as any);
 * ```
 */
export const createProxyFetchOptions = (
  targetUrl: string,
  baseOptions: RequestInit = {},
  config?: ProxyConfig
): ProxyFetchOptions => {
  const agent = createProxyAgent(targetUrl, config);

  return {
    ...baseOptions,
    agent: agent || undefined
  };
};

/**
 * Performs a fetch request with proxy support
 *
 * @param url - The URL to fetch
 * @param options - Fetch options
 * @param config - Proxy configuration object
 * @returns Promise resolving to the fetch response
 *
 * @example
 * ```typescript
 * const response = await fetchWithProxy(
 *   'https://api.example.com',
 *   { headers: { 'Content-Type': 'application/json' } }
 * );
 * ```
 */
export const fetchWithProxy = async (
  url: string,
  options: RequestInit = {},
  config?: ProxyConfig
): Promise<Response> => {
  const proxyOptions = createProxyFetchOptions(url, options, config);

  // Use type assertion to support agent property for proxy functionality
  return fetch(url, proxyOptions as any);
};