// Supabase client stub - routes to backend API
// This allows the frontend Supabase code to work with our Express backend

interface User {
  id: string;
  email?: string;
}

interface Session {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user: User;
}

interface AuthResponse {
  data: { session: Session | null; user: User | null };
  error: any;
}

interface StorageFileApi {
  upload(path: string, file: File): Promise<{ data: any; error: any }>;
  createSignedUrl(path: string, expiresIn: number): Promise<{ data: { signedUrl: string } | null; error: any }>;
  download(path: string): Promise<{ data: Blob | null; error: any }>;
}

interface StorageApi {
  from(bucket: string): StorageFileApi;
}

interface DatabaseApi {
  from(table: string): {
    select(query?: string): any;
    insert(data: any): any;
    update(data: any): any;
    delete(): any;
    eq(column: string, value: any): any;
    order(column: string, options?: any): any;
    single(): any;
    limit(count: number): any;
  };
}

interface FunctionsApi {
  invoke(name: string, options?: { body?: any }): Promise<{ data: any; error: any }>;
}

interface AuthApi {
  getSession(): Promise<AuthResponse>;
  onAuthStateChange(callback: (event: string, session: Session | null) => void): { data: { subscription: any } };
  signInWithPassword(credentials: { email: string; password: string }): Promise<AuthResponse>;
  signInWithOtp(options: { email: string }): Promise<{ data: any; error: any }>;
  signUp(credentials: { email: string; password: string }): Promise<AuthResponse>;
  signOut(): Promise<{ error: any }>;
}

// Mock user session for development
const mockUser: User = {
  id: 'dev-user-123',
  email: 'dev@example.com'
};

const mockSession: Session = {
  access_token: 'mock-token',
  refresh_token: 'mock-refresh',
  expires_at: Date.now() / 1000 + 3600, // 1 hour from now
  user: mockUser
};

let currentSession: Session | null = mockSession;
let authCallbacks: ((event: string, session: Session | null) => void)[] = [];

// Helper to make API calls to our Express backend
const apiCall = async (endpoint: string, options: RequestInit = {}) => {
  // Route API calls to backend server on port 3001
  const backendUrl = window.location.hostname === 'localhost' 
    ? 'http://localhost:3001' 
    : `${window.location.protocol}//${window.location.hostname}:3001`;
    
  const response = await fetch(`${backendUrl}/api${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${currentSession?.access_token || ''}`,
      ...options.headers,
    },
    ...options,
  });
  
  if (!response.ok) {
    throw new Error(`API call failed: ${response.statusText}`);
  }
  
  return response.json();
};

const supabaseStub = {
  auth: {
    getSession: async (): Promise<AuthResponse> => {
      return { data: { session: currentSession, user: currentSession?.user || null }, error: null };
    },

    onAuthStateChange: (callback: (event: string, session: Session | null) => void) => {
      authCallbacks.push(callback);
      // Immediately call with current session
      setTimeout(() => callback('SIGNED_IN', currentSession), 0);
      return { data: { subscription: { unsubscribe: () => {} } } };
    },

    signInWithPassword: async ({ email, password }: { email: string; password: string }): Promise<AuthResponse> => {
      // For development, always succeed
      currentSession = { ...mockSession, user: { ...mockUser, email } };
      authCallbacks.forEach(cb => cb('SIGNED_IN', currentSession));
      return { data: { session: currentSession, user: currentSession.user }, error: null };
    },

    signInWithOtp: async ({ email }: { email: string }) => {
      return { data: { user: null, session: null }, error: null };
    },

    signUp: async ({ email, password }: { email: string; password: string }): Promise<AuthResponse> => {
      currentSession = { ...mockSession, user: { ...mockUser, email } };
      authCallbacks.forEach(cb => cb('SIGNED_IN', currentSession));
      return { data: { session: currentSession, user: currentSession.user }, error: null };
    },

    signOut: async () => {
      currentSession = null;
      authCallbacks.forEach(cb => cb('SIGNED_OUT', null));
      return { error: null };
    }
  } as AuthApi,

  storage: {
    from: (bucket: string): StorageFileApi => ({
      upload: async (path: string, file: File) => {
        // For development, simulate successful upload
        return { data: { path, id: 'mock-file-id' }, error: null };
      },

      createSignedUrl: async (path: string, expiresIn: number) => {
        // Return a mock signed URL - in a real implementation this would call the backend
        return { 
          data: { signedUrl: `/api/files/${encodeURIComponent(path)}?expires=${Date.now() + expiresIn * 1000}` }, 
          error: null 
        };
      },

      download: async (path: string) => {
        try {
          const response = await fetch(`/api/files/${encodeURIComponent(path)}`);
          const blob = await response.blob();
          return { data: blob, error: null };
        } catch (error) {
          return { data: null, error };
        }
      }
    })
  } as StorageApi,

  from: (table: string) => {
    const buildQuery = (baseQuery: any = {}) => {
      const query = { ...baseQuery };
      
      return {
        select: (columns = '*') => {
          query.select = columns;
          return buildQuery(query);
        },
        
        insert: (data: any) => {
          query.method = 'POST';
          query.data = data;
          return {
            ...buildQuery(query),
            returning: () => buildQuery(query),
            single: () => buildQuery(query)
          };
        },
        
        update: (data: any) => {
          query.method = 'PATCH';
          query.data = data;
          return buildQuery(query);
        },
        
        delete: () => {
          query.method = 'DELETE';
          return buildQuery(query);
        },
        
        eq: (column: string, value: any) => {
          query.filters = query.filters || {};
          query.filters[column] = value;
          return buildQuery(query);
        },
        
        order: (column: string, options: any = {}) => {
          query.order = { column, ...options };
          return buildQuery(query);
        },
        
        limit: (count: number) => {
          query.limit = count;
          return buildQuery(query);
        },
        
        single: () => {
          query.single = true;
          return buildQuery(query);
        },

        // Execute the query by calling our backend API
        then: async (resolve: (result: any) => void, reject?: (error: any) => void) => {
          try {
            let endpoint = `/${table}`;
            let options: RequestInit = { method: query.method || 'GET' };
            
            if (query.data) {
              options.body = JSON.stringify(query.data);
            }
            
            // Add query parameters for filters, ordering, etc.
            const params = new URLSearchParams();
            if (query.filters) {
              Object.entries(query.filters).forEach(([key, value]) => {
                params.append(key, String(value));
              });
            }
            if (query.order) {
              params.append('order', `${query.order.column}.${query.order.ascending === false ? 'desc' : 'asc'}`);
            }
            if (query.limit) {
              params.append('limit', String(query.limit));
            }
            
            if (params.toString()) {
              endpoint += `?${params.toString()}`;
            }
            
            const result = await apiCall(endpoint, options);
            resolve({ data: result, error: null });
          } catch (error) {
            if (reject) {
              reject({ data: null, error });
            } else {
              resolve({ data: null, error });
            }
          }
        }
      };
    };
    
    return buildQuery();
  },

  functions: {
    invoke: async (name: string, options: { body?: any } = {}) => {
      try {
        let endpoint = '';
        // Map Supabase function names to backend API endpoints
        switch (name) {
          case 'generate-flashcards':
            endpoint = '/flashcards/generate';
            break;
          case 'process-material':
            endpoint = '/materials/process';
            break;
          case 'grade-response':
            endpoint = '/grading/grade';
            break;
          case 'text-to-speech':
            endpoint = '/speech/text-to-speech';
            break;
          default:
            throw new Error(`Unknown function: ${name}`);
        }
        
        const result = await apiCall(endpoint, {
          method: 'POST',
          body: JSON.stringify(options.body || {})
        });
        return { data: result, error: null };
      } catch (error) {
        return { data: null, error };
      }
    }
  } as FunctionsApi
};

export const supabase = supabaseStub;
export default supabase;