
'use client';

import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import {
  FileUp,
  Scissors,
  FileText,
  Clock,
  Settings,
  Save,
  Trash2,
  Loader2,
  Languages,
  PlusCircle,
  File,
  AlertTriangle,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { useTranslation } from '@/hooks/use-translation';
import { ImageCropper, type Cutout } from '@/components/image-cropper';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
// import { convertPdfToImage } from '@/ai/flows/convert-pdf-flow';
import { extractTextFromCutouts } from '@/ai/flows/extract-text-flow';
import { fetchPdfFromUrl } from '@/ai/flows/fetch-pdf-flow';

// Mock function to replace the removed flow
const convertPdfToImage = async (input: { pdfDataUri: string }): Promise<{ imageDataUri: string }> => {
    console.warn("PDF to image conversion is currently disabled.");
    // Return an empty or placeholder string to signify failure
    return { imageDataUri: "" };
}


type ExtractedTable = {
  cutoutIndex: number;
  text: string;
  mqttTopic: string;
};

type Schedule = {
  interval: number;
  unit: 'minutes' | 'hours' | 'days';
  weekdays: string[];
  monthDays: string;
};

type MqttConfig = {
  host: string;
  port: string;
  user: string;
};

type DocumentConfig = {
  id: string;
  name: string;
  pdfUrl: string;
  imageUrl: string | null;
  cutouts: Cutout[];
  extractedTables: ExtractedTable[];
  schedule: Schedule;
};

const createNewDocument = (index: number): DocumentConfig => ({
    id: new Date().toISOString() + Math.random(),
    name: `Document ${index}`,
    pdfUrl: '',
    imageUrl: null,
    cutouts: [],
    extractedTables: [],
    schedule: {
      interval: 1,
      unit: 'hours',
      weekdays: [],
      monthDays: '',
    },
});


export default function Home() {
  const { t, setLanguage, language } = useTranslation();
  const { toast } = useToast();

  const [documents, setDocuments] = useLocalStorage<DocumentConfig[]>('documents', []);
  const [selectedDocId, setSelectedDocId] = useLocalStorage<string | null>('selectedDocId', null);
  const [isClient, setIsClient] = useState(false);

  const [mqttConfig, setMqttConfig] = useLocalStorage<MqttConfig>(
    'mqttConfig',
    { host: '', port: '1883', user: '' }
  );

  const [isLoading, setIsLoading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  
  useEffect(() => {
    // This effect runs only on the client, after the initial server render
    setIsClient(true);
    if (localStorage.getItem('documents') === null) {
      const initialDoc = createNewDocument(1);
      setDocuments([initialDoc]);
      setSelectedDocId(initialDoc.id);
    }
  }, [setDocuments, setSelectedDocId]);
  
  useEffect(() => {
    document.title = t('app.title');
  }, [t, language]);
  
  const selectedDoc = documents.find(doc => doc.id === selectedDocId);
  
  const updateSelectedDoc = (updater: (doc: DocumentConfig) => DocumentConfig) => {
    if (!selectedDocId) return;
    setDocuments(docs => docs.map(doc => doc.id === selectedDocId ? updater(doc) : doc));
  }
  
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const pdfDataUri = event.target?.result as string;
        const response = await convertPdfToImage({ pdfDataUri });
        
        if (!response.imageDataUri) {
          toast({
            variant: 'destructive',
            title: t('error.title'),
            description: t('error.pdfConversionFailed'),
          });
          updateSelectedDoc(doc => ({
            ...doc,
            pdfUrl: file.name,
            imageUrl: null, // Explicitly set to null on failure
            cutouts: [],
            extractedTables: [],
          }));
        } else {
           updateSelectedDoc(doc => ({
            ...doc,
            pdfUrl: file.name, 
            imageUrl: response.imageDataUri,
            cutouts: [],
            extractedTables: [],
          }));
          toast({
            title: t('success.title'),
            description: t('success.pdfConverted'),
          });
        }
      } catch (error) {
        console.error('Error converting PDF:', error);
        toast({
          variant: 'destructive',
          title: t('error.title'),
          description: t('error.pdfConversionFailed'),
        });
      } finally {
        setIsLoading(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };


  const handleConvertToImage = async () => {
    if (!selectedDoc || !selectedDoc.pdfUrl) {
      toast({
        variant: 'destructive',
        title: t('error.title'),
        description: t('error.pdfUrlRequired'),
      });
      return;
    }
    setIsLoading(true);
    try {
      const { pdfDataUri } = await fetchPdfFromUrl({ url: selectedDoc.pdfUrl });
      
      if (!pdfDataUri) {
        throw new Error('PDF data URI is empty after fetching.');
      }
      
      const imageResponse = await convertPdfToImage({ pdfDataUri });

      if (!imageResponse.imageDataUri) {
          toast({
            variant: 'destructive',
            title: t('error.title'),
            description: t('error.pdfConversionFailed'),
          });
          updateSelectedDoc(doc => ({
            ...doc,
            imageUrl: null, // Explicitly set to null on failure
            cutouts: [],
            extractedTables: [],
          }));
      } else {
        updateSelectedDoc(doc => ({
          ...doc,
          imageUrl: imageResponse.imageDataUri,
          cutouts: [],
          extractedTables: [],
        }));
        toast({
          title: t('success.title'),
          description: t('success.pdfConverted'),
        });
      }
    } catch(error) {
       console.error('Error fetching or converting PDF from URL:', error);
       toast({
        variant: 'destructive',
        title: t('error.title'),
        description: t('error.invalidUrl'),
      });
    } finally {
      setIsLoading(false);
    }
  };
  
  const setCutouts = (cutouts: Cutout[] | ((prev: Cutout[]) => Cutout[])) => {
    updateSelectedDoc(doc => {
      const newCutouts = typeof cutouts === 'function' ? cutouts(doc.cutouts) : cutouts;
      return {...doc, cutouts: newCutouts};
    });
  }

  const handleExtractText = async () => {
    if (!selectedDoc || !selectedDoc.imageUrl || selectedDoc.cutouts.length === 0) {
      toast({
        variant: 'destructive',
        title: t('error.title'),
        description: t('error.noCutouts'),
      });
      return;
    }
    setIsExtracting(true);
    try {
      const response = await extractTextFromCutouts({
        imageDataUri: selectedDoc.imageUrl,
        cutouts: selectedDoc.cutouts,
      });

      const newTables = response.extractions.map((extraction, index) => ({
        cutoutIndex: index,
        text: extraction.text,
        mqttTopic: `pdf-scraper/${selectedDoc.name.replace(/\s+/g, '-')}/table-${index + 1}`,
      }));

      updateSelectedDoc(doc => ({ ...doc, extractedTables: newTables }));
      toast({
        title: t('success.title'),
        description: t('success.textExtracted'),
      });
    } catch (error) {
      console.error('Error extracting text:', error);
      toast({
        variant: 'destructive',
        title: t('error.title'),
        description: t('error.textExtractionFailed'),
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleTopicChange = (index: number, newTopic: string) => {
     updateSelectedDoc(doc => {
        const updatedTables = [...doc.extractedTables];
        updatedTables[index].mqttTopic = newTopic;
        return {...doc, extractedTables: updatedTables};
     });
  };

  const handleWeekdayChange = (day: string, checked: boolean) => {
    updateSelectedDoc(doc => {
      const newWeekdays = checked
        ? [...doc.schedule.weekdays, day]
        : doc.schedule.weekdays.filter((d) => d !== day);
      return {...doc, schedule: {...doc.schedule, weekdays: newWeekdays}};
    });
  };
  
  const handleSaveAndSchedule = () => {
    toast({
        title: t('success.scheduleSavedTitle'),
        description: t('success.scheduleSavedDescription'),
    });
  }

  const handleAddDocument = () => {
    const newDoc = createNewDocument(documents.length + 1);
    setDocuments([...documents, newDoc]);
    setSelectedDocId(newDoc.id);
  }

  const handleDeleteDocument = (docId: string) => {
    if (documents.length === 1) {
        toast({
            variant: 'destructive',
            title: t('error.title'),
            description: t('error.cannotDeleteLastDoc'),
        });
        return;
    }
    setDocuments(docs => docs.filter(d => d.id !== docId));
    if (selectedDocId === docId) {
        setSelectedDocId(documents.find(d => d.id !== docId)?.id || null);
    }
  }

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  if (!isClient) {
    // Render nothing or a loading spinner on the server or during the initial client render
    return null;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="py-10">
        <div className="container mx-auto max-w-4xl px-4">
          <div className="flex justify-center items-center relative">
            <h1 className="text-4xl font-bold tracking-tight text-center font-headline">
              {t('app.title')}
            </h1>
            <div className="absolute right-0">
               <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label={t('language.switcher')}>
                    <Languages className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setLanguage('en')} disabled={language === 'en'}>
                    {t('language.english')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setLanguage('de')} disabled={language === 'de'}>
                    {t('language.german')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <p className="mt-2 text-lg text-muted-foreground text-center">
            {t('app.description')}
          </p>
        </div>
      </header>

      <main className="container mx-auto max-w-4xl px-4 pb-16">
        <div className="space-y-8">

           {/* Document Management */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <File className="text-primary" />
                {t('docManager.title')}
              </CardTitle>
              <CardDescription>{t('docManager.description')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                {documents.map(doc => (
                  <div key={doc.id} className={cn(
                    "flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors",
                    doc.id === selectedDocId ? 'bg-primary/10 border-primary' : 'hover:bg-muted/50'
                  )} onClick={() => setSelectedDocId(doc.id)}>
                    <div className="flex-grow">
                      <Input 
                        value={doc.name} 
                        onChange={e => setDocuments(docs => docs.map(d => d.id === doc.id ? {...d, name: e.target.value} : d))}
                        className="border-none text-base font-medium focus-visible:ring-0"
                      />
                    </div>
                     <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={e => e.stopPropagation()}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('docManager.deleteTitle')}</AlertDialogTitle>
                          <AlertDialogDescription>
                            {t('docManager.deleteDescription', { docName: doc.name })}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDeleteDocument(doc.id)} className="bg-destructive hover:bg-destructive/90">
                            {t('common.delete')}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                ))}
              </div>
              <Button onClick={handleAddDocument} variant="outline" className="w-full">
                <PlusCircle className="mr-2" />
                {t('docManager.add')}
              </Button>
            </CardContent>
          </Card>

          {selectedDoc ? (
            <>
              {/* Step 1: PDF URL */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileUp className="text-primary" />
                    {t('step1.title')}
                  </CardTitle>
                  <CardDescription>{t('step1.description')}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex w-full items-center space-x-2">
                      <Input
                        type="url"
                        placeholder={t('step1.urlPlaceholder')}
                        value={selectedDoc.pdfUrl}
                        onChange={(e) => updateSelectedDoc(doc => ({...doc, pdfUrl: e.target.value, imageUrl: null, cutouts: [], extractedTables: []}))}
                        disabled={isLoading}
                      />
                      <Button
                        onClick={handleConvertToImage}
                        disabled={isLoading}
                        className="w-48"
                      >
                        {isLoading ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          t('step1.buttonUrl')
                        )}
                      </Button>
                    </div>
                    <div className="relative flex items-center justify-center my-4">
                        <Separator className="w-full" />
                        <span className="absolute bg-background px-2 text-muted-foreground">{t('common.or')}</span>
                    </div>
                    <div>
                        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="application/pdf" className="hidden" />
                        <Button onClick={() => fileInputRef.current?.click()} disabled={isLoading} variant="outline" className="w-full">
                            {isLoading ? <Loader2 className="animate-spin mr-2" /> : <FileUp className="mr-2" />}
                            {t('step1.buttonFile')}
                        </Button>
                    </div>
                </CardContent>
              </Card>

              {/* Step 2: Define Cutouts */}
              {selectedDoc.imageUrl ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Scissors className="text-primary" />
                      {t('step2.title')}
                    </CardTitle>
                    <CardDescription>{t('step2.description')}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ImageCropper
                      imageUrl={selectedDoc.imageUrl}
                      cutouts={selectedDoc.cutouts}
                      setCutouts={setCutouts as React.Dispatch<React.SetStateAction<Cutout[]>>}
                      disabled={isExtracting}
                    />
                  </CardContent>
                  <CardFooter className="flex-col items-stretch gap-4 md:flex-row md:justify-end">
                     {selectedDoc.cutouts.length > 0 && (
                      <p className="text-sm text-muted-foreground self-center mr-auto">
                        {t('step2.cutoutsDefined', { count: selectedDoc.cutouts.length })}
                      </p>
                     )}
                    <Button
                      onClick={handleExtractText}
                      disabled={isExtracting || selectedDoc.cutouts.length === 0}
                      className="w-full md:w-48"
                    >
                      {isExtracting ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        t('step2.button')
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              ) : (
                 selectedDoc.pdfUrl && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-destructive">
                                <AlertTriangle />
                                {t('error.imageConversionFailedTitle')}
                            </CardTitle>
                             <CardDescription>
                                {t('error.imageConversionFailedDescription')}
                            </CardDescription>
                        </CardHeader>
                    </Card>
                 )
              )}

              {/* Step 3: Extracted Data */}
              {selectedDoc.extractedTables.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="text-primary" />
                      {t('step3.title')}
                    </CardTitle>
                    <CardDescription>{t('step3.description')}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {selectedDoc.extractedTables.map((table, index) => (
                      <div key={index}>
                        <div className="space-y-2">
                          <Label htmlFor={`mqtt-topic-${index}`}>
                            {t('step3.topicLabel', { index: index + 1 })}
                          </Label>
                          <Input
                            id={`mqtt-topic-${index}`}
                            value={table.mqttTopic}
                            onChange={(e) => handleTopicChange(index, e.target.value)}
                          />
                          <pre className="mt-2 h-32 w-full overflow-auto rounded-md border bg-secondary p-4 text-sm text-secondary-foreground">
                            <code>{table.text}</code>
                          </pre>
                        </div>
                        {index < selectedDoc.extractedTables.length - 1 && <Separator className="mt-6" />}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
              
              {selectedDoc.extractedTables.length > 0 && (
                <>
                  {/* Step 4: Scheduling */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Clock className="text-primary" />
                        {t('step4.title')}
                      </CardTitle>
                      <CardDescription>{t('step4.description')}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="interval-value">{t('step4.intervalLabel')}</Label>
                          <div className="flex items-center gap-2">
                            <Input
                              id="interval-value"
                              type="number"
                              min="1"
                              value={selectedDoc.schedule.interval}
                              onChange={(e) =>
                                updateSelectedDoc(doc => ({...doc, schedule: {...doc.schedule, interval: Math.max(1, parseInt(e.target.value, 10) || 1)}}))
                              }
                              className="w-24"
                            />
                            <Select
                              value={selectedDoc.schedule.unit}
                              onValueChange={(value) =>
                                updateSelectedDoc(doc => ({...doc, schedule: {...doc.schedule, unit: value as Schedule['unit']}}))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={t('step4.unitPlaceholder')} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="minutes">{t('step4.units.minutes')}</SelectItem>
                                <SelectItem value="hours">{t('step4.units.hours')}</SelectItem>
                                <SelectItem value="days">{t('step4.units.days')}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                         <div className="space-y-2">
                          <Label htmlFor="month-days">{t('step4.monthDaysLabel')}</Label>
                          <Input
                              id="month-days"
                              placeholder={t('step4.monthDaysPlaceholder')}
                              value={selectedDoc.schedule.monthDays}
                              onChange={(e) =>
                                updateSelectedDoc(doc => ({...doc, schedule: {...doc.schedule, monthDays: e.target.value}}))
                              }
                            />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>{t('step4.weekdaysLabel')}</Label>
                        <div className="flex flex-wrap gap-4">
                          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                            <div key={day} className="flex items-center space-x-2">
                              <Checkbox
                                id={`weekday-${day}`}
                                checked={selectedDoc.schedule.weekdays.includes(day)}
                                onCheckedChange={(checked) => handleWeekdayChange(day, !!checked)}
                              />
                              <Label htmlFor={`weekday-${day}`} className="font-normal">{t(`weekdays.${day.toLowerCase()}`)}</Label>
                            </div>
                          ))}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Step 5: MQTT Config */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Settings className="text-primary" />
                        {t('step5.title')}
                      </CardTitle>
                      <CardDescription>{t('step5.description')}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="mqtt-host">{t('step5.hostLabel')}</Label>
                          <Input id="mqtt-host" placeholder="mqtt.example.com" value={mqttConfig.host} onChange={e => setMqttConfig(c => ({...c, host: e.target.value}))}/>
                        </div>
                         <div className="space-y-2">
                          <Label htmlFor="mqtt-port">{t('step5.portLabel')}</Label>
                          <Input id="mqtt-port" type="number" placeholder="1883" value={mqttConfig.port} onChange={e => setMqttConfig(c => ({...c, port: e.target.value}))}/>
                        </div>
                      </div>
                       <div className="space-y-2">
                          <Label htmlFor="mqtt-user">{t('step5.userLabel')}</Label>
                          <Input id="mqtt-user" placeholder="username" value={mqttConfig.user} onChange={e => setMqttConfig(c => ({...c, user: e.target.value}))}/>
                        </div>
                         <div className="space-y-2">
                          <Label htmlFor="mqtt-password">{t('step5.passwordLabel')}</Label>
                          <Input id="mqtt-password" type="password" placeholder="••••••••"/>
                        </div>
                    </CardContent>
                    <CardFooter className="flex justify-end">
                      <Button onClick={handleSaveAndSchedule} className="w-full md:w-auto">
                        <Save className="mr-2" />
                        {t('step5.button')}
                      </Button>
                    </CardFooter>
                  </Card>
                </>
              )}
            </>
          ) : (
             <Card>
                <CardContent className="pt-6">
                    <div className="text-center text-muted-foreground">
                        <p>{t('docManager.noSelection.title')}</p>
                        <p>{t('docManager.noSelection.description')}</p>
                    </div>
                </CardContent>
             </Card>
          )}
        </div>
      </main>
    </div>
  );
}
