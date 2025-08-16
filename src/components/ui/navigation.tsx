import { cn } from "@/lib/utils";

interface NavigationProps {
  className?: string;
}

export function Navigation({ className }: NavigationProps) {
  return (
    <nav className={cn("flex items-center justify-between w-full px-6 py-4", className)}>
      <div className="flex items-center space-x-2">
        <div className="w-8 h-8 bg-gradient-to-r from-brand-purple to-brand-pink rounded-lg flex items-center justify-center">
          <span className="text-white font-bold text-sm">LX</span>
        </div>
        <span className="text-foreground font-semibold text-xl">LearnX</span>
      </div>
      
      <div className="hidden md:flex items-center space-x-8">
        <a 
          href="#about" 
          className="text-muted-foreground hover:text-foreground transition-colors duration-200"
        >
          About
        </a>
        <a 
          href="#contact" 
          className="text-muted-foreground hover:text-foreground transition-colors duration-200"
        >
          Contact
        </a>
      </div>
    </nav>
  );
}