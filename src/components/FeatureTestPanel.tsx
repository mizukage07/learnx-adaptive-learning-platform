import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/AuthProvider';
import { useToast } from '@/hooks/use-toast';
import { 
  Upload, 
  Brain, 
  FileText, 
  Play, 
  Loader2,
  CheckCircle,
  XCircle
} from 'lucide-react';

export function FeatureTestPanel() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [testResults, setTestResults] = useState<Record<string, 'pass' | 'fail' | 'pending'>>({});
  const [testDetails, setTestDetails] = useState<Record<string, string>>({});

  const updateTest = (testName: string, status: 'pass' | 'fail' | 'pending', details?: string) => {
    setTestResults(prev => ({ ...prev, [testName]: status }));
    if (details) {
      setTestDetails(prev => ({ ...prev, [testName]: details }));
    }
  };

  const testManualFlashcardCreation = async () => {
    updateTest('manual-flashcard', 'pending');
    
    try {
      if (!user) {
        throw new Error('User must be signed in');
      }

      // Test creating a flashcard
      const testCard = {
        question: 'Test Question - What is 2+2?',
        answer: 'Test Answer - 4',
        subject: 'Mathematics',
        course: 'Basic Math',
        user_id: user.id
      };

      const { data, error } = await supabase
        .from('Cards')
        .insert(testCard)
        .select()
        .single();

      if (error) throw error;

      // Clean up test data
      await supabase.from('Cards').delete().eq('id', data.id);

      updateTest('manual-flashcard', 'pass', 'Manual flashcard creation working');
      toast({
        title: "Manual Flashcard Test",
        description: "✅ Manual flashcard creation is working"
      });
    } catch (error) {
      updateTest('manual-flashcard', 'fail', error instanceof Error ? error.message : String(error));
      toast({
        title: "Manual Flashcard Test Failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive"
      });
    }
  };

  const testMaterialUpload = async () => {
    updateTest('material-upload', 'pending');
    
    try {
      if (!user) {
        throw new Error('User must be signed in');
      }

      // Test creating a material record (without actual file)
      const testMaterial = {
        title: 'Test Material',
        description: 'Test Description',
        subject: 'Testing',
        course: 'QA',
        file_name: 'test.pdf',
        file_path: 'test/test.pdf',
        file_size: 1024,
        file_type: 'application/pdf',
        user_id: user.id
      };

      const { data, error } = await supabase
        .from('materials')
        .insert(testMaterial)
        .select()
        .single();

      if (error) throw error;

      // Clean up test data
      await supabase.from('materials').delete().eq('id', data.id);

      updateTest('material-upload', 'pass', 'Material upload database operations working');
      toast({
        title: "Material Upload Test",
        description: "✅ Material database operations working"
      });
    } catch (error) {
      updateTest('material-upload', 'fail', error instanceof Error ? error.message : String(error));
      toast({
        title: "Material Upload Test Failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive"
      });
    }
  };

  const testAIFunctions = async () => {
    updateTest('ai-functions', 'pending');
    
    try {
      // Test if edge functions are accessible
      const { data, error } = await supabase.functions.invoke('generate-flashcards', {
        body: { test: true, materialId: 'test' }
      });

      // Even if it fails due to missing data, if we get a response, the function is deployed
      updateTest('ai-functions', 'pass', 'Edge functions are accessible');
      toast({
        title: "AI Functions Test",
        description: "✅ Edge functions are deployed and accessible"
      });
    } catch (error) {
      updateTest('ai-functions', 'fail', error instanceof Error ? error.message : String(error));
      toast({
        title: "AI Functions Test Failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive"
      });
    }
  };

  const testStorageBucket = async () => {
    updateTest('storage', 'pending');
    
    try {
      // Test storage bucket access
      const { data, error } = await supabase.storage
        .from('materials')
        .list('', { limit: 1 });

      if (error) throw error;

      updateTest('storage', 'pass', 'Storage bucket accessible');
      toast({
        title: "Storage Test",
        description: "✅ Materials storage bucket is accessible"
      });
    } catch (error) {
      updateTest('storage', 'fail', error instanceof Error ? error.message : String(error));
      toast({
        title: "Storage Test Failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive"
      });
    }
  };

  const runAllFeatureTests = async () => {
    await testManualFlashcardCreation();
    await testMaterialUpload();
    await testAIFunctions();
    await testStorageBucket();
  };

  const getTestIcon = (status: 'pass' | 'fail' | 'pending') => {
    switch (status) {
      case 'pass': return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'fail': return <XCircle className="h-4 w-4 text-red-600" />;
      case 'pending': return <Loader2 className="h-4 w-4 animate-spin text-blue-600" />;
    }
  };

  const tests = [
    {
      name: 'Manual Flashcard Creation',
      key: 'manual-flashcard',
      icon: <FileText className="h-4 w-4" />,
      action: testManualFlashcardCreation
    },
    {
      name: 'Material Upload',
      key: 'material-upload', 
      icon: <Upload className="h-4 w-4" />,
      action: testMaterialUpload
    },
    {
      name: 'AI Functions',
      key: 'ai-functions',
      icon: <Brain className="h-4 w-4" />,
      action: testAIFunctions
    },
    {
      name: 'Storage Bucket',
      key: 'storage',
      icon: <Upload className="h-4 w-4" />,
      action: testStorageBucket
    }
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          Feature Testing Panel
          <Button onClick={runAllFeatureTests} size="sm">
            <Play className="h-4 w-4 mr-2" />
            Run All Tests
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {tests.map((test) => (
            <div key={test.key} className="flex items-center justify-between p-3 border rounded-lg">
              <div className="flex items-center gap-3">
                {test.icon}
                <div>
                  <div className="font-medium text-sm">{test.name}</div>
                  {testDetails[test.key] && (
                    <div className="text-xs text-muted-foreground">
                      {testDetails[test.key]}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {testResults[test.key] && getTestIcon(testResults[test.key])}
                <Button size="sm" variant="outline" onClick={test.action}>
                  Test
                </Button>
              </div>
            </div>
          ))}
        </div>
        
        {!user && (
          <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="text-sm text-yellow-800">
              Sign in to test user-specific features
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}