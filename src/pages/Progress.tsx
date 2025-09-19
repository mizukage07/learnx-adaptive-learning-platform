import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress as ProgressBar } from '@/components/ui/progress';
import { Navigation } from '@/components/ui/navigation';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, Target, Calendar, Award, Brain, BookOpen, Zap, Trophy } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import * as React from 'react';

interface AnalyticsOverview {
  totalAttempts: number;
  correctAttempts: number;
  accuracy: number;
  totalMaterials: number;
  manualCards: number;
  aiQuestions: number;
}

interface DailyProgress {
  date: string;
  totalAttempts: number;
  correctAttempts: number;
  accuracy: number;
}

interface SubjectPerformance {
  subject: string;
  course: string;
  totalAttempts: number;
  accuracy: number;
}

interface StudyStreak {
  currentStreak: number;
  longestStreak: number;
  totalStudyDays: number;
  studiedToday: boolean;
}

interface RecentActivity {
  id: string;
  created_at: string;
  is_correct: boolean;
  question_text: string;
  difficulty: string;
  material_title: string;
}

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#0088fe'];

// Access the apiCall function from supabase client
const apiCall = (supabase as any).apiCall || (async (endpoint: string, options: RequestInit = {}) => {
  const backendUrl = window.location.hostname === 'localhost' 
    ? 'http://localhost:3001' 
    : `${window.location.protocol}//${window.location.hostname}:3001`;
    
  const session = await supabase.auth.getSession();
  const response = await fetch(`${backendUrl}/api${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.data.session?.access_token || ''}`,
      ...options.headers,
    },
    ...options,
  });
  
  if (!response.ok) {
    throw new Error(`API call failed: ${response.statusText}`);
  }
  
  return response.json();
});

// Custom hooks for analytics data using React Query
const useAnalyticsOverview = () => {
  return useQuery({
    queryKey: ['/api/analytics/overview'],
    queryFn: () => apiCall('/analytics/overview')
  });
};

const useDailyProgress = () => {
  return useQuery({
    queryKey: ['/api/analytics/daily-progress'],
    queryFn: () => apiCall('/analytics/daily-progress')
  });
};

const useSubjectPerformance = () => {
  return useQuery({
    queryKey: ['/api/analytics/subject-performance'],
    queryFn: () => apiCall('/analytics/subject-performance')
  });
};

const useStudyStreak = () => {
  return useQuery({
    queryKey: ['/api/analytics/study-streak'],
    queryFn: () => apiCall('/analytics/study-streak')
  });
};

const useRecentActivity = () => {
  return useQuery({
    queryKey: ['/api/analytics/recent-activity'],
    queryFn: () => apiCall('/analytics/recent-activity')
  });
};

export default function Progress() {
  const { toast } = useToast();
  
  // Use React Query hooks for data fetching
  const overviewQuery = useAnalyticsOverview();
  const dailyProgressQuery = useDailyProgress();
  const subjectPerformanceQuery = useSubjectPerformance();
  const studyStreakQuery = useStudyStreak();
  const recentActivityQuery = useRecentActivity();
  
  const loading = overviewQuery.isLoading || dailyProgressQuery.isLoading || 
                  subjectPerformanceQuery.isLoading || studyStreakQuery.isLoading || 
                  recentActivityQuery.isLoading;

  // Handle errors with useEffect to avoid infinite renders
  const hasError = overviewQuery.error || dailyProgressQuery.error || 
                   subjectPerformanceQuery.error || studyStreakQuery.error || 
                   recentActivityQuery.error;

  React.useEffect(() => {
    if (hasError) {
      toast({
        title: 'Error loading analytics',
        description: 'Unable to load your progress data',
        variant: 'destructive'
      });
    }
  }, [hasError, toast]);

  const getStreakBadge = (streak: number) => {
    if (streak >= 30) return { icon: <Trophy className="h-4 w-4" />, color: 'bg-yellow-500', text: 'Legendary' };
    if (streak >= 14) return { icon: <Award className="h-4 w-4" />, color: 'bg-purple-500', text: 'Master' };
    if (streak >= 7) return { icon: <Zap className="h-4 w-4" />, color: 'bg-blue-500', text: 'On Fire' };
    if (streak >= 3) return { icon: <Target className="h-4 w-4" />, color: 'bg-green-500', text: 'Building' };
    return { icon: <Calendar className="h-4 w-4" />, color: 'bg-gray-500', text: 'Starting' };
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="container mx-auto px-4 py-8">
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-muted-foreground">Loading your progress...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2" data-testid="text-progress-title">Your Learning Progress</h1>
          <p className="text-muted-foreground">Track your study habits and performance over time</p>
        </div>

        {/* Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Questions Answered</CardTitle>
              <Brain className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-total-attempts">{overviewQuery.data?.totalAttempts || 0}</div>
              <p className="text-xs text-muted-foreground">
                {overviewQuery.data?.correctAttempts || 0} correct answers
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Accuracy Rate</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-accuracy">{overviewQuery.data?.accuracy || 0}%</div>
              <ProgressBar value={overviewQuery.data?.accuracy || 0} className="mt-2" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Study Materials</CardTitle>
              <BookOpen className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-total-materials">{overviewQuery.data?.totalMaterials || 0}</div>
              <p className="text-xs text-muted-foreground">
                {overviewQuery.data?.aiQuestions || 0} AI questions generated
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Study Streak</CardTitle>
              {studyStreakQuery.data && getStreakBadge(studyStreakQuery.data.currentStreak).icon}
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-study-streak">{studyStreakQuery.data?.currentStreak || 0} days</div>
              <Badge 
                className={`mt-2 ${studyStreakQuery.data ? getStreakBadge(studyStreakQuery.data.currentStreak).color : 'bg-gray-500'} text-white`}
              >
                {studyStreakQuery.data ? getStreakBadge(studyStreakQuery.data.currentStreak).text : 'Starting'}
              </Badge>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="progress" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="progress">Daily Progress</TabsTrigger>
            <TabsTrigger value="subjects">Subject Performance</TabsTrigger>
            <TabsTrigger value="streaks">Study Streaks</TabsTrigger>
            <TabsTrigger value="activity">Recent Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="progress">
            <Card>
              <CardHeader>
                <CardTitle>Daily Progress (Last 30 Days)</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={dailyProgressQuery.data || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={formatDate}
                    />
                    <YAxis />
                    <Tooltip 
                      labelFormatter={(value) => `Date: ${formatDate(value)}`}
                      formatter={(value: any, name: string) => [
                        name === 'accuracy' ? `${value}%` : value,
                        name === 'totalAttempts' ? 'Questions' : name === 'accuracy' ? 'Accuracy' : 'Correct'
                      ]}
                    />
                    <Line type="monotone" dataKey="totalAttempts" stroke="#8884d8" strokeWidth={2} name="totalAttempts" />
                    <Line type="monotone" dataKey="accuracy" stroke="#82ca9d" strokeWidth={2} name="accuracy" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="subjects">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Manual Flashcards Performance</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={subjectPerformanceQuery.data?.manual || []}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="subject" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="accuracy" fill="#8884d8" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>AI Questions Performance</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={subjectPerformanceQuery.data?.ai || []}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="subject" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="accuracy" fill="#82ca9d" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="streaks">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Current Streak</CardTitle>
                </CardHeader>
                <CardContent className="text-center">
                  <div className="text-4xl font-bold mb-2" data-testid="text-current-streak">
                    {studyStreakQuery.data?.currentStreak || 0}
                  </div>
                  <p className="text-muted-foreground">consecutive days</p>
                  {studyStreakQuery.data?.studiedToday && (
                    <Badge className="mt-2 bg-green-500 text-white">Studied Today!</Badge>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Longest Streak</CardTitle>
                </CardHeader>
                <CardContent className="text-center">
                  <div className="text-4xl font-bold mb-2" data-testid="text-longest-streak">
                    {studyStreakQuery.data?.longestStreak || 0}
                  </div>
                  <p className="text-muted-foreground">your best record</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Total Study Days</CardTitle>
                </CardHeader>
                <CardContent className="text-center">
                  <div className="text-4xl font-bold mb-2" data-testid="text-total-study-days">
                    {studyStreakQuery.data?.totalStudyDays || 0}
                  </div>
                  <p className="text-muted-foreground">days with activity</p>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="activity">
            <Card>
              <CardHeader>
                <CardTitle>Recent Activity</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {!recentActivityQuery.data || recentActivityQuery.data.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">
                      No recent activity. Start studying to see your progress here!
                    </p>
                  ) : (
                    recentActivityQuery.data.map((activity) => (
                      <div 
                        key={activity.id} 
                        className="flex items-center justify-between p-4 border rounded-lg"
                        data-testid={`activity-${activity.id}`}
                      >
                        <div className="flex-1">
                          <p className="font-medium truncate">{activity.question_text}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant={activity.difficulty === 'hard' ? 'destructive' : activity.difficulty === 'medium' ? 'default' : 'secondary'}>
                              {activity.difficulty}
                            </Badge>
                            {activity.material_title && (
                              <span className="text-sm text-muted-foreground">
                                from {activity.material_title}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={activity.is_correct ? 'default' : 'destructive'}>
                            {activity.is_correct ? 'Correct' : 'Incorrect'}
                          </Badge>
                          <span className="text-sm text-muted-foreground">
                            {new Date(activity.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}