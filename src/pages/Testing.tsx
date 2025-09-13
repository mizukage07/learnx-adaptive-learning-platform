import { TestingSuite } from '@/components/TestingSuite';
import { DatabaseHealthCheck } from '@/components/DatabaseHealthCheck';
import { FeatureTestPanel } from '@/components/FeatureTestPanel';
import { ConfigurationCheck } from '@/components/ConfigurationCheck';
import { SystemStatus } from '@/components/SystemStatus';
import { Navigation } from '@/components/ui/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function Testing() {
  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      <main className="container mx-auto px-4 py-8">
        <Tabs defaultValue="comprehensive" className="space-y-6">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="comprehensive">Comprehensive Tests</TabsTrigger>
            <TabsTrigger value="database">Database Health</TabsTrigger>
            <TabsTrigger value="features">Feature Tests</TabsTrigger>
            <TabsTrigger value="config">Configuration</TabsTrigger>
            <TabsTrigger value="system">System Status</TabsTrigger>
          </TabsList>
          
          <TabsContent value="comprehensive">
            <TestingSuite />
          </TabsContent>
          
          <TabsContent value="database">
            <DatabaseHealthCheck />
          </TabsContent>
          
          <TabsContent value="features">
            <FeatureTestPanel />
          </TabsContent>
          
          <TabsContent value="config">
            <ConfigurationCheck />
          </TabsContent>
          
          <TabsContent value="system">
            <SystemStatus />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}