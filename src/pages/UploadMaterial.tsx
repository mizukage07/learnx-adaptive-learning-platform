import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Navigation } from "@/components/ui/navigation";
import { Upload, FileText, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

const UploadMaterial = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    subject: "",
    course: "",
    customCourse: ""
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const subjects = [
    "Mathematics", "Science", "History", "Literature", "Computer Science",
    "Physics", "Chemistry", "Biology", "Geography", "Economics", "Psychology"
  ];

  const getCourseOptions = (subject: string) => {
    const courseMap: Record<string, string[]> = {
      "Mathematics": ["Algebra", "Calculus", "Statistics", "Geometry"],
      "Science": ["General Science", "Physics", "Chemistry", "Biology"],
      "Computer Science": ["Programming", "Data Structures", "Algorithms", "Web Development"],
      // Add more as needed
    };
    return courseMap[subject] || [];
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type and size
      const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
      const maxSize = 50 * 1024 * 1024; // 50MB

      if (!allowedTypes.includes(file.type)) {
        toast({
          title: "Invalid file type",
          description: "Please select a PDF, DOC, DOCX, or TXT file.",
          variant: "destructive"
        });
        return;
      }

      if (file.size > maxSize) {
        toast({
          title: "File too large",
          description: "File size must be less than 50MB.",
          variant: "destructive"
        });
        return;
      }

      setSelectedFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !formData.title) {
      toast({
        title: "Missing information",
        description: "Please provide a title and select a file.",
        variant: "destructive"
      });
      return;
    }

    setIsUploading(true);

    try {
      // Generate unique file path
      const fileExt = selectedFile.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
      const filePath = `materials/${fileName}`;

      // Upload file to storage
      const { error: uploadError } = await supabase.storage
        .from('materials')
        .upload(filePath, selectedFile);

      if (uploadError) throw uploadError;

      // Save material data to database
      const course = formData.course === "Other" ? formData.customCourse : formData.course;

      const { data: materialData, error: dbError } = await supabase
        .from('materials')
        .insert({
          title: formData.title,
          description: formData.description,
          subject: formData.subject,
          course: course,
          file_name: selectedFile.name,
          file_path: filePath,
          file_size: selectedFile.size,
          file_type: selectedFile.type,
          conversion_status: selectedFile.type === 'application/pdf' ? 'pending' : 'not_needed'
        })
        .select()
        .single();

      if (dbError) throw dbError;

      // If it's a PDF, trigger conversion to Word
      if (selectedFile.type === 'application/pdf' && materialData) {
        try {
          console.log('Triggering PDF to Word conversion for:', materialData.id);
          
          // Use built-in PDF to Word conversion
          const { convertPdfToWord } = await import('@/utils/pdfToWordConverter');
          const result = await convertPdfToWord(
            materialData.id,
            filePath,
            selectedFile.name
          );
          
          if (!result.success) {
            console.error('PDF conversion failed:', result.error);
            // Update status to failed but don't block the upload
            await supabase
              .from('materials')
              .update({ conversion_status: 'failed' })
              .eq('id', materialData.id);
          }
        } catch (conversionError) {
          console.error('Error starting conversion:', conversionError);
          await supabase
            .from('materials')
            .update({ conversion_status: 'failed' })
            .eq('id', materialData.id);
        }
      }

      toast({
        title: "Material uploaded successfully!",
        description: selectedFile.type === 'application/pdf' 
          ? "Your PDF is being converted to Word format for enhanced features."
          : "Your study material has been saved."
      });

      navigate('/library');
    } catch (error) {
      console.error('Upload error:', error);
      toast({
        title: "Upload failed",
        description: "Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="h-5 w-5" />
                Upload Study Material
              </CardTitle>
              <CardDescription>
                Upload PDFs, documents, or textbooks to create flashcards from
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* File Upload */}
              <div className="space-y-2">
                <Label htmlFor="file">Select File</Label>
                <div className="relative border-2 border-dashed border-muted-foreground/25 rounded-lg p-6 text-center">
                  {selectedFile ? (
                    <div className="flex items-center justify-center gap-2 text-primary">
                      <FileText className="h-8 w-8" />
                      <div>
                        <p className="font-medium">{selectedFile.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-muted-foreground">Click to select a file</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        PDF, DOC, DOCX, TXT (max 50MB)
                      </p>
                    </div>
                  )}
                  <Input
                    id="file"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt"
                    onChange={handleFileSelect}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>

              {/* Title */}
              <div className="space-y-2">
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Enter material title"
                />
              </div>

              {/* Description */}
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Optional description of the material"
                  rows={3}
                />
              </div>

              {/* Subject */}
              <div className="space-y-2">
                <Label htmlFor="subject">Subject</Label>
                <Select onValueChange={(value) => setFormData(prev => ({ ...prev, subject: value, course: "" }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a subject" />
                  </SelectTrigger>
                  <SelectContent>
                    {subjects.map(subject => (
                      <SelectItem key={subject} value={subject}>
                        {subject}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Course */}
              {formData.subject && (
                <div className="space-y-2">
                  <Label htmlFor="course">Course</Label>
                  <Select onValueChange={(value) => setFormData(prev => ({ ...prev, course: value }))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a course" />
                    </SelectTrigger>
                    <SelectContent>
                      {getCourseOptions(formData.subject).map(course => (
                        <SelectItem key={course} value={course}>
                          {course}
                        </SelectItem>
                      ))}
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Custom Course */}
              {formData.course === "Other" && (
                <div className="space-y-2">
                  <Label htmlFor="customCourse">Custom Course</Label>
                  <Input
                    id="customCourse"
                    value={formData.customCourse}
                    onChange={(e) => setFormData(prev => ({ ...prev, customCourse: e.target.value }))}
                    placeholder="Enter course name"
                  />
                </div>
              )}

              {/* Upload Button */}
              <Button 
                onClick={handleUpload} 
                disabled={isUploading || !selectedFile || !formData.title}
                className="w-full"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  'Upload Material'
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default UploadMaterial;