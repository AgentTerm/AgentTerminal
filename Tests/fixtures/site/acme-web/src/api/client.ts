export enum Method {
  Get = 'GET',
  Post = 'POST',
  Delete = 'DELETE',
}

export interface RequestOptions {
  headers?: Record<string, string>;
  retries?: number;
  signal?: AbortSignal;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class ApiClient {
  static readonly defaultRetries = 2;
  private readonly baseUrl: string;
  private token: (() => Promise<string>) | null = null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  /** Attach a bearer token to every request from now on. */
  authorize(token: () => Promise<string>): void {
    this.token = token;
  }

  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(Method.Get, path, undefined, options);
  }

  post<T>(path: string, body: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(Method.Post, path, body, options);
  }

  delete(path: string, options?: RequestOptions): Promise<void> {
    return this.request<void>(Method.Delete, path, undefined, options);
  }

  private async request<T>(method: Method, path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
    const retries = options.retries ?? ApiClient.defaultRetries;
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const headers: Record<string, string> = { 'content-type': 'application/json', ...options.headers };
        if (this.token) headers.authorization = 'Bearer ' + (await this.token());
        const response = await fetch(this.baseUrl + path, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: options.signal,
        });
        if (response.ok) return (await response.json()) as T;
        lastError = new ApiError(response.status, response.statusText);
        // Client errors will not get better on a second try.
        if (response.status < 500) break;
      } catch (error) {
        lastError = error;
      }
      await delay(200 * 2 ** attempt);
    }
    throw lastError;
  }
}
