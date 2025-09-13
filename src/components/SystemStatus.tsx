import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/AuthProvider';
import { 
  Server, 
  Database, 
  Cloud, 
  Key, 
  RefreshCw,
  CheckCircle,
  XCircle,
  AlertTriangle
} from 'lucide-react';

interface SystemCheck {
  name: string;
  status: 'healthy' | 'warning' | 'error' | 'checking';
  message: string;
  icon: React.ReactNode;
}

export function SystemStatus() {
  const { user, session } = useAuth();
  const [checks, setChecks] = useState<SystemCheck[]>([]);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const updateCheck = (name: string, updates: Partial<SystemCheck>) => {
    setChecks(prev => prev.map(check => 
      check.name === name ? { ...check, ...updates } : check
    ));
  };

  const initializeChecks = () => {
    setChecks([
      {
        name: 'Supabase Connection',
        status: 'checking',
        message: 'Testing connection...',
        icon: <Server className="h-4 w-4" />
      },
      {
        name: 'Database Access',
        status: 'checking', 
        message: 'Checking database access...',
        icon: <Database className="h-4 w-4" />
      },
      {
        name: 'Storage Bucket',
        status: 'checking',
        message: 'Verifying storage access...',
        icon: <Cloud className="h-4 w-4" />
      },
      {
        name: 'Authentication',
        status: 'checking',
        message: 'Checking auth status...',
        icon: <Key className="h-4 w-4" />
      }
    ]);
  };

  const runSystemChecks = async () => {
    initializeChecks();

    // Check 1: Supabase Connection
    try {
      const { data, error } = await supabase.from('materials').select('count').limit(1);
      updateCheck('Supabase Connection', {
        status: error ? 'error' : 'healthy',
        message: error ? 'Connection failed' : 'Connected successfully'
      });
    } catch (error) {
      updateCheck('Supabase Connection', {
        status: 'error',
        message: 'Connection error'
      });
    }

    // Check 2: Database Access
    try {
      const tables = ['materials', 'Cards', 'material_chunks', 'questions', 'attempts'];
      let accessibleTables = 0;
      
      for (const table of tables) {
        try {
          await supabase.from(table).select('*').limit(1);
          accessibleTables++;
        } catch (e) {
          console.warn(`Table ${table} not accessible:`, e);
        }
      }

      updateCheck('Database Access', {
        status: accessibleTables === tables.length ? 'healthy' : accessibleTables > 0 ? 'warning' : 'error',
        message: `${accessibleTables}/${tables.length} tables accessible`
      });
    } catch (error) {
      updateCheck('Database Access', {
        status: 'error',
        message: 'Database access failed'
      });
    }

    // Check 3: Storage Bucket
    try {
      const { data, error } = await supabase.storage.from('materials').list('', { limit: 1 });
      updateCheck('Storage Bucket', {
        status: error ? 'error' : 'healthy',
        message: error ? 'Storage access failed' : 'Storage accessible'
      });
    } catch (error) {
      updateCheck('Storage Bucket', {
        status: 'error',
        message: 'Storage check failed'
      });
    }

    // Check 4: Authentication
    updateCheck('Authentication', {
      status: user ? 'healthy' : 'warning',
      message: user ? `Signed in as ${user.email || 'anonymous'}` : 'Not signed in'
    });

    setLastUpdate(new Date());
  };

  useEffect(() => {
    runSystemChecks();
  }, [user]);

  const getStatusColor = (status: SystemCheck['status']) => {
    switch (status) {
      case 'healthy': return 'text-green-600';
      case 'warning': return 'text-yellow-600';
      case 'error': return 'text-red-600';
      case 'checking': return 'text-blue-600';
    }
  };

  const getStatusIcon = (status: SystemCheck['status']) => {
    switch (status) {
      case 'healthy': return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'warning': return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
      case 'error': return <XCircle className="h-4 w-4 text-red-600" />;
      case 'checking': return <RefreshCw className="h-4 w-4 animate-spin text-blue-600" />;
    }
  };

  const getStatusBadge = (status: SystemCheck['status']) => {
    const variants = {
      healthy: 'default',
      warning: 'secondary', 
      error: 'destructive',
      checking: 'outline'
    } as const;

    return (
      <Badge variant={variants[status]} className="text-xs">
        {status.toUpperCase()}
      </Badge>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          System Status
          <Button variant="outline" size="sm" onClick={runSystemChecks}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {checks.map((check) => (
            <div key={check.name} className="flex items-center justify-between p-3 border rounded-lg">
              <div className="flex items-center gap-3">
                <div className={getStatusColor(check.status)}>
                  {check.icon}
                </div>
                <div>
                  <div className="font-medium text-sm">{check.name}</div>
                  <div className="text-xs text-muted-foreground">{check.message}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {getStatusIcon(check.status)}
                {getStatusBadge(check.status)}
              </div>
            </div>
          ))}
        </div>
        
        {lastUpdate && (
          <div className="mt-4 text-xs text-muted-foreground text-center">
            Last updated: {lastUpdate.toLocaleTimeString()}
          </div>
        )}
      </CardContent>
    </Card>
  );
}