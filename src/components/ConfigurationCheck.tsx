import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import { 
  Settings, 
  CheckCircle, 
  XCircle, 
  AlertTriangle,
  ExternalLink,
  Copy,
  Eye,
  EyeOff
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ConfigItem {
  name: string;
  value: string | null;
  required: boolean;
  status: 'present' | 'missing' | 'invalid';
  description: string;
}

export function ConfigurationCheck() {
  const { toast } = useToast();
  const [configs, setConfigs] = useState<ConfigItem[]>([]);
  const [showValues, setShowValues] = useState(false);
  const [checking, setChecking] = useState(false);

  const checkConfiguration = async () => {
    setChecking(true);
    
    const configChecks: ConfigItem[] = [
      {
        name: 'Supabase URL',
        value: 'https://gelfgbzyujbyhvcbbhck.supabase.co',
        required: true,
        status: 'present',
        description: 'Supabase project URL'
      },
      {
        name: 'Supabase Anon Key',
        value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        required: true,
        status: 'present',
        description: 'Public API key for client-side operations'
      }
    ];

    // Test if edge functions are configured
    try {
      const { data, error } = await supabase.functions.invoke('generate-flashcards', {
        body: { test: true }
      });
      configChecks.push({
        name: 'Edge Functions',
        value: 'Deployed',
        required: true,
        status: 'present',
        description: 'Supabase Edge Functions for AI processing'
      });
    } catch (error) {
      configChecks.push({
        name: 'Edge Functions',
        value: null,
        required: true,
        status: 'missing',
        description: 'Edge functions not accessible'
      });
    }

    // Check storage bucket
    try {
      await supabase.storage.from('materials').list('', { limit: 1 });
      configChecks.push({
        name: 'Storage Bucket',
        value: 'materials',
        required: true,
        status: 'present',
        description: 'Storage bucket for uploaded files'
      });
    } catch (error) {
      configChecks.push({
        name: 'Storage Bucket',
        value: null,
        required: true,
        status: 'missing',
        description: 'Materials storage bucket not accessible'
      });
    }

    setConfigs(configChecks);
    setChecking(false);
  };

  useEffect(() => {
    checkConfiguration();
  }, []);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied to clipboard",
      description: "Configuration value copied"
    });
  };

  const getStatusIcon = (status: ConfigItem['status']) => {
    switch (status) {
      case 'present': return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'missing': return <XCircle className="h-4 w-4 text-red-600" />;
      case 'invalid': return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
    }
  };

  const getStatusBadge = (status: ConfigItem['status']) => {
    const variants = {
      present: 'default',
      missing: 'destructive',
      invalid: 'secondary'
    } as const;

    return <Badge variant={variants[status]}>{status.toUpperCase()}</Badge>;
  };

  const missingRequired = configs.filter(c => c.required && c.status !== 'present');

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Configuration Status
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowValues(!showValues)}
              >
                {showValues ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {showValues ? 'Hide' : 'Show'} Values
              </Button>
              <Button variant="outline" size="sm" onClick={checkConfiguration}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {missingRequired.length > 0 && (
            <Alert className="mb-4">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                {missingRequired.length} required configuration(s) missing. 
                Some features may not work properly.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-3">
            {configs.map((config) => (
              <div key={config.name} className="flex items-center justify-between p-3 border rounded-lg">
                <div className="flex items-center gap-3 flex-1">
                  {getStatusIcon(config.status)}
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{config.name}</span>
                      {config.required && (
                        <Badge variant="outline" className="text-xs">Required</Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">{config.description}</div>
                    {showValues && config.value && (
                      <div className="text-xs font-mono bg-muted p-1 rounded mt-1 flex items-center gap-2">
                        <span className="truncate flex-1">
                          {config.value.length > 50 ? `${config.value.substring(0, 50)}...` : config.value}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0"
                          onClick={() => copyToClipboard(config.value!)}
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(config.status)}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {missingRequired.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-destructive">Setup Required</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                To fix configuration issues:
              </p>
              <ol className="text-sm space-y-2 ml-4">
                <li>1. Check the DATABASE_SETUP.md file for required SQL schema</li>
                <li>2. Ensure edge functions are deployed with proper environment variables</li>
                <li>3. Verify storage bucket policies allow file operations</li>
                <li>4. Configure OpenAI API key in Supabase secrets</li>
              </ol>
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => window.open('/DATABASE_SETUP.md', '_blank')}
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                View Setup Instructions
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}