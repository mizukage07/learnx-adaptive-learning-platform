// Client-side API service to replace Supabase calls
const API_BASE_URL = process.env.NODE_ENV === 'production' 
  ? '/api' 
  : 'http://localhost:3001/api';

// Supabase-compatible user session interfaces
export interface User {
  id: string;
  email?: string;
  isAnonymous?: boolean;
  app_metadata: any;
  user_metadata: any;
  aud: string;
  created_at: string;
}

export interface Session {
  user: User;
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at: number;
  token_type: string;
}

class ApiClient {
  private session: Session | null = null;
  
  // Auth interface to replace Supabase auth
  auth = {
    getSession: () => {
      return Promise.resolve({ data: { session: this.session }, error: null });
    },
    
    signInAnonymously: async () => {
      const user: User = {
        id: 'guest-' + Math.random().toString(36).substring(2, 15),
        isAnonymous: true,
        app_metadata: {},
        user_metadata: {},
        aud: 'authenticated',
        created_at: new Date().toISOString()
      };
      
      const expiresAt = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
      const session: Session = {
        user,
        access_token: 'anonymous-token-' + Math.random().toString(36),
        refresh_token: 'refresh-token-' + Math.random().toString(36),
        expires_in: 3600,
        expires_at: expiresAt,
        token_type: 'bearer'
      };

      this.session = session;
      localStorage.setItem('session', JSON.stringify(session));
      
      // Trigger auth state change
      this.notifyAuthChange('SIGNED_IN', session);
      
      return { error: null };
    },

    signInWithOtp: async ({ email, options }: { email: string; options?: { emailRedirectTo?: string } }) => {
      // Mock implementation - in a real app, this would send an email
      console.log('Mock OTP sign-in for:', email);
      return { error: { message: 'OTP sign-in not implemented in this demo' } };
    },

    signInWithOAuth: async ({ provider, options }: { provider: string; options?: { redirectTo?: string } }) => {
      // Mock implementation - in a real app, this would redirect to OAuth provider
      console.log('Mock OAuth sign-in for:', provider);
      return { error: { message: 'OAuth sign-in not implemented in this demo' } };
    },

    exchangeCodeForSession: async (code: string) => {
      // Mock implementation
      console.log('Mock exchange code for session:', code);
      return { data: { session: null }, error: { message: 'Code exchange not implemented in this demo' } };
    },

    signOut: async () => {
      this.session = null;
      localStorage.removeItem('session');
      this.notifyAuthChange('SIGNED_OUT', null);
      return { error: null };
    },

    onAuthStateChange: (callback: (event: string, session: Session | null) => void) => {
      this.authChangeCallbacks.push(callback);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              const index = this.authChangeCallbacks.indexOf(callback);
              if (index > -1) {
                this.authChangeCallbacks.splice(index, 1);
              }
            }
          }
        }
      };
    }
  };

  constructor() {
    // Load session from localStorage
    const savedSession = localStorage.getItem('session');
    if (savedSession) {
      try {
        this.session = JSON.parse(savedSession);
      } catch (e) {
        localStorage.removeItem('session');
      }
    }
  }

  // Simple auth state change notification
  private authChangeCallbacks: Array<(event: string, session: Session | null) => void> = [];

  private notifyAuthChange(event: string, session: Session | null) {
    this.authChangeCallbacks.forEach(callback => callback(event, session));
  }

  // API methods
  async processMaterial(materialId: string, extractedText?: string) {
    const response = await fetch(`${API_BASE_URL}/materials/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.session && { 'Authorization': `Bearer ${this.session.access_token}` })
      },
      body: JSON.stringify({ materialId, extractedText })
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  }

  async generateFlashcards(materialId: string, limit = 6) {
    if (!this.session) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/flashcards/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.session.access_token}`
      },
      body: JSON.stringify({ 
        materialId, 
        userId: this.session.user.id, 
        limit 
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  }

  async textToSpeech(text: string, voice = 'alloy', speed = 1.0) {
    const response = await fetch(`${API_BASE_URL}/speech/text-to-speech`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.session && { 'Authorization': `Bearer ${this.session.access_token}` })
      },
      body: JSON.stringify({ text, voice, speed })
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  }

  async gradeResponse(questionId: string, studentResponse: string) {
    if (!this.session) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/grading/grade`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.session.access_token}`
      },
      body: JSON.stringify({ 
        questionId, 
        studentResponse, 
        userId: this.session.user.id 
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  }

  // Database methods (mock implementations for now)
  from(table: string) {
    return {
      select: (columns?: string) => ({
        eq: (column: string, value: any) => ({
          single: () => Promise.resolve({ data: null, error: null }),
          limit: (n: number) => Promise.resolve({ data: [], error: null }),
        }),
        limit: (n: number) => Promise.resolve({ data: [], error: null }),
        order: (column: string, options?: any) => Promise.resolve({ data: [], error: null }),
      }),
      insert: (data: any) => ({
        select: () => Promise.resolve({ data: null, error: null }),
      }),
      update: (data: any) => ({
        eq: (column: string, value: any) => Promise.resolve({ data: null, error: null }),
      }),
      delete: () => ({
        eq: (column: string, value: any) => Promise.resolve({ data: null, error: null }),
      })
    };
  }

  // Storage methods (mock implementations for now)
  storage = {
    from: (bucket: string) => ({
      download: (path: string) => Promise.resolve({ data: null, error: null }),
      upload: (path: string, file: File) => Promise.resolve({ data: null, error: null }),
      remove: (paths: string[]) => Promise.resolve({ data: null, error: null }),
      createSignedUrl: (path: string, expiresIn: number) => 
        Promise.resolve({ data: { signedUrl: '' }, error: null }),
      list: (path?: string) => Promise.resolve({ data: [], error: null }),
    })
  };

  // Functions methods
  functions = {
    invoke: (functionName: string, options?: any) => {
      // Route to appropriate API endpoint
      switch (functionName) {
        case 'process-material':
          return this.processMaterial(options.body.materialId, options.body.extractedText);
        case 'generate-flashcards':
          return this.generateFlashcards(options.body.materialId, options.body.limit);
        case 'text-to-speech':
          return this.textToSpeech(options.body.text, options.body.voice, options.body.speed);
        case 'grade-response':
          return this.gradeResponse(options.body.questionId, options.body.studentResponse);
        default:
          return Promise.resolve({ data: null, error: { message: 'Function not implemented' } });
      }
    }
  };
}

export const apiClient = new ApiClient();