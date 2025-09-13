import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/AuthProvider';
import { useToast } from '@/hooks/use-toast';
import { Database, CheckCircle, XCircle, AlertTriangle, RefreshCw } from 'lucide-react';

interface TableHealth {
  name: string;
  exists: boolean;
  accessible: boolean;
  rowCount: number;
  error?: string;
}

export function DatabaseHealthCheck() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [checking, setChecking] = useState(false);
  const [tables, setTables] = useState<TableHealth[]>([]);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);

  const tablesToCheck = [
    'materials',
    'Cards',
    'material_chunks', 
    'questions',
    'attempts',
    'learner_history',
    'material_highlights'
  ];

  const checkTableHealth = async (tableName: string): Promise<TableHealth> => {
    try {
      // Test if table exists and is accessible
      const { count, error } = await supabase
        .from(tableName)
        .select('*', { count: 'exact', head: true });

      if (error) {
        return {
          name: tableName,
          exists: false,
          accessible: false,
          rowCount: 0,
          error: error.message
        };
      }

      return {
        name: tableName,
        exists: true,
        accessible: true,
        rowCount: count || 0
      };
    } catch (error) {
      return {
        name: tableName,
        exists: false,
        accessible: false,
        rowCount: 0,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  };

  const runHealthCheck = async () => {
    setChecking(true);
    try {
      const results = await Promise.all(
        tablesToCheck.map(table => checkTableHealth(table))
      );
      setTables(results);
      setLastCheck(new Date());
      
      const failedTables = results.filter(t => !t.accessible);
      if (failedTables.length > 0) {
        toast({
          title: "Database Issues Detected",
          description: `${failedTables.length} table(s) have issues`,
          variant: "destructive"
        });
      } else {
        toast({
          title: "Database Health Check Complete",
          description: "All tables are accessible"
        });
      }
    } catch (error) {
      toast({
        title: "Health Check Failed",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive"
      });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    runHealthCheck();
  }, []);

  const getTableStatus = (table: TableHealth) => {
    if (!table.exists) return { icon: <XCircle className="h-4 w-4 text-red-600" />, status: 'Missing' };
    if (!table.accessible) return { icon: <AlertTriangle className="h-4 w-4 text-yellow-600" />, status: 'Error' };
    return { icon: <CheckCircle className="h-4 w-4 text-green-600" />, status: 'Healthy' };
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Database Health Check
          </div>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={runHealthCheck}
            disabled={checking}
          >
            {checking ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Refresh
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {tables.map((table) => {
            const { icon, status } = getTableStatus(table);
            return (
              <div key={table.name} className="flex items-center justify-between p-3 border rounded-lg">
                <div className="flex items-center gap-3">
                  {icon}
                  <div>
                    <div className="font-medium text-sm">{table.name}</div>
                    {table.accessible && (
                      <div className="text-xs text-muted-foreground">
                        {table.rowCount} rows
                      </div>
                    )}
                    {table.error && (
                      <div className="text-xs text-red-600 font-mono">
                        {table.error}
                      </div>
                    )}
                  </div>
                </div>
                <Badge variant={status === 'Healthy' ? 'default' : status === 'Missing' ? 'destructive' : 'secondary'}>
                  {status}
                </Badge>
              </div>
            );
          })}
        </div>
        
        {lastCheck && (
          <div className="mt-4 text-xs text-muted-foreground text-center">
            Last checked: {lastCheck.toLocaleTimeString()}
          </div>
        )}
        
        {!user && (
          <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="text-sm text-yellow-800">
              <AlertTriangle className="h-4 w-4 inline mr-2" />
              Sign in to test user-specific database access
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}