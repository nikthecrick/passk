'use client';

import { AlertTriangle, Shield, Lock } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface HTTPSWarningProps {
  onSwitchToHTTPS?: () => void;
}

export default function HTTPSWarning({ onSwitchToHTTPS }: HTTPSWarningProps) {
  const isHTTPS = typeof window !== 'undefined' && window.location.protocol === 'https:';
  
  if (isHTTPS) {
    return null;
  }

  return (
    <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-4">
        <Alert className="border-orange-200 bg-orange-50 dark:bg-orange-950/20">
          <AlertTriangle className="h-4 w-4 text-orange-600" />
          <AlertTitle className="text-orange-800 dark:text-orange-200">
            ⚠️ Insecure Connection Detected
          </AlertTitle>
          <AlertDescription className="text-orange-700 dark:text-orange-300">
            Passkeys require a secure HTTPS connection to function properly. You're currently using HTTP.
          </AlertDescription>
        </Alert>

        <div className="bg-card p-4 rounded-lg border space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-green-600" />
            <span className="font-medium">Why HTTPS is Required:</span>
          </div>
          <ul className="text-sm text-muted-foreground space-y-1 ml-7">
            <li>• Passkeys only work in secure contexts</li>
            <li>• Protects against man-in-the-middle attacks</li>
            <li>• Required by WebAuthn/FIDO2 standards</li>
            <li>• Ensures private keys stay secure</li>
          </ul>
        </div>

        <div className="bg-card p-4 rounded-lg border space-y-3">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-blue-600" />
            <span className="font-medium">Quick Fix:</span>
          </div>
          <div className="text-sm space-y-2">
            <p><strong>Option 1:</strong> Run with HTTPS</p>
            <code className="block bg-muted p-2 rounded text-xs">
              npm run dev:https
            </code>
            
            <p className="pt-2"><strong>Option 2:</strong> Visit HTTPS version</p>
            <Button 
              onClick={() => {
                window.location.href = 'https://localhost:3000';
                onSwitchToHTTPS?.();
              }}
              className="w-full"
              variant="outline"
            >
              Switch to HTTPS (Accept Certificate Warning)
            </Button>
          </div>
        </div>

        <Alert className="border-blue-200 bg-blue-50 dark:bg-blue-950/20">
          <AlertDescription className="text-blue-700 dark:text-blue-300 text-sm">
            For development, you'll need to accept the browser's security warning about self-signed certificates. This is normal and safe for local development.
          </AlertDescription>
        </Alert>
      </div>
    </div>
  );
}