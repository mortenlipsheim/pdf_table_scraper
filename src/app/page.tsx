
'use client';

import React, { useState, useEffect, useTransition } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  FileUp,
  Scissors,
  FileText,
  Clock,
  Save,
  Trash2,
  Loader2,
  Languages,
  PlusCircle,
  File,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/hooks/use-translation';
import { ImageCropper } from '@/components/image-cropper';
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
import { fetchPdfFromUrl } from '@/ai/flows/fetch-pdf-flow';
import { convertPdfToImage, extractValuesFromPdfCutouts, type ExtractedCutout, type Cutout } from '@/lib/pdf-utils';
import { getDocuments, saveDocuments, type DocumentConfig } from '@/lib/document-actions';


const createNewDocument = (index: number): DocumentConfig => ({
    id: new Date().toISOString() + Math.random(),
    name: `Document ${index}`,
    pdfUrl: '',
    pdfDataUri: null,
    imageUrl: null,
    cutouts: [],
    extractedData: [],
    schedule: {
      time: '09:00',
      weekdays: [],
      isFirstDayOfMonth: false,
      isLastDayOfMonth: false,
    },
});


export default function Home() {
  const { t, setLanguage, language } = useTranslation();
  const { toast } = useToast();

  const [documents, setDocuments] = useState<DocumentConfig[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [isClient, setIsClient] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [isLoading, setIsLoading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  
  const loadDocs = async () => {
    const docs = await getDocuments();
    setDocuments(docs);
    if (docs.length > 0 && !docs.some(d => d.id === selectedDocId)) {
        const lastSelected = localStorage.getItem('selectedDocId');
        setSelectedDocId(docs.find(d => d.id === lastSelected) ? lastSelected : docs[0].id);
    } else if (docs.length === 0) {
        // If there are no docs on the server, create one
        const initialDoc = createNewDocument(1);
        await saveDocuments([initialDoc]);
        setDocuments([initialDoc]);
        setSelectedDocId(initialDoc.id);
    }
  }

  useEffect(() => {
    setIsClient(true);
    loadDocs();
  }, []);
  
  useEffect(() => {
    document.title = t('app.title');
    if (selectedDocId) {
        localStorage.setItem('selectedDocId', selectedDocId);
    }
  }, [t, language, selectedDocId]);
  
  const selectedDoc = documents.find(doc => doc.id === selectedDocId);
  
  const updateSelectedDoc = (updater: (doc: DocumentConfig) => DocumentConfig) => {
    if (!selectedDocId) return;
    const newDocs = documents.map(doc => doc.id === selectedDocId ? updater(doc) : doc);
    setDocuments(newDocs);

    startTransition(async () => {
        await saveDocuments(newDocs);
    });
  }
  
  const processPdfData = async (pdfDataUri: string, sourceName: string) => {
    setIsLoading(true);
    try {
      const { imageDataUri } = await convertPdfToImage({ pdfDataUri });

      if (!imageDataUri) {
        throw new Error(t('error.pdfConversionFailed'));
      }
      
      updateSelectedDoc(doc => ({
        ...doc,
        pdfUrl: sourceName, 
        pdfDataUri: pdfDataUri,
        imageUrl: imageDataUri,
        cutouts: [],
        extractedData: [],
      }));
      toast({
        title: t('success.title'),
        description: t('success.pdfConverted'),
      });
    } catch (error) {
      console.error('Error converting PDF:', error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      toast({
        variant: 'destructive',
        title: t('error.title'),
        description: errorMessage,
      });
       updateSelectedDoc(doc => ({
        ...doc,
        pdfUrl: sourceName,
        pdfDataUri: pdfDataUri,
        imageUrl: null,
        cutouts: [],
        extractedData: [],
      }));
    } finally {
      setIsLoading(false);
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const pdfDataUri = event.target?.result as string;
      await processPdfData(pdfDataUri, file.name);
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
      
      await processPdfData(pdfDataUri, selectedDoc.pdfUrl);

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
      return {...doc, cutouts: newCutouts, extractedData: []};
    });
  }

  const handleExtractText = async () => {
    if (!selectedDoc || !selectedDoc.pdfDataUri || selectedDoc.cutouts.length === 0) {
      toast({
        variant: 'destructive',
        title: t('error.title'),
        description: t('error.noCutouts'),
      });
      return;
    }
    setIsExtracting(true);
    try {
      const response = await extractValuesFromPdfCutouts({
        pdfDataUri: selectedDoc.pdfDataUri,
        cutouts: selectedDoc.cutouts,
        documentName: selectedDoc.name,
      });

      updateSelectedDoc(doc => ({ ...doc, extractedData: response.extractedCutouts }));
      toast({
        title: t('success.title'),
        description: t('success.textExtracted'),
      });
    } catch (error) {
      console.error('Error extracting text:', error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      toast({
        variant: 'destructive',
        title: t('error.title'),
        description: t('error.textExtractionFailed') + `_ ${errorMessage}`
      });
    } finally {
      setIsExtracting(false);
    }
  };
  
  const handleTopicChange = (cutoutIndex: number, valueId: string, newTopic: string) => {
     updateSelectedDoc(doc => {
        const updatedExtractedData = doc.extractedData.map(cutoutData => {
            if (cutoutData.cutoutIndex === cutoutIndex) {
                const updatedValues = cutoutData.values.map(v => 
                    v.id === valueId ? { ...v, topic: newTopic } : v
                );
                return { ...cutoutData, values: updatedValues };
            }
            return cutoutData;
        });
        return { ...doc, extractedData: updatedExtractedData };
     });
  };

  const handlePublishChange = (cutoutIndex: number, valueId: string, shouldPublish: boolean) => {
     updateSelectedDoc(doc => {
        const updatedExtractedData = doc.extractedData.map(cutoutData => {
            if (cutoutData.cutoutIndex === cutoutIndex) {
                const updatedValues = cutoutData.values.map(v => 
                    v.id === valueId ? { ...v, publish: shouldPublish } : v
                );
                return { ...cutoutData, values: updatedValues };
            }
            return cutoutData;
        });
        return { ...doc, extractedData: updatedExtractedData };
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
    startTransition(async () => {
      await saveDocuments(documents);
      toast({
          title: t('success.scheduleSavedTitle'),
          description: t('success.scheduleSavedDescription'),
      });
    });
  }

  const handleAddDocument = () => {
    const newDoc = createNewDocument(documents.length + 1);
    const newDocs = [...documents, newDoc];
    setDocuments(newDocs);
    setSelectedDocId(newDoc.id);
    startTransition(async () => {
      await saveDocuments(newDocs);
    });
  }

  const handleDeleteDocument = (docId: string) => {
    if (documents.length <= 1) {
        toast({
            variant: 'destructive',
            title: t('error.title'),
            description: t('error.cannotDeleteLastDoc'),
        });
        return;
    }
    const newDocs = documents.filter(d => d.id !== docId);
    setDocuments(newDocs);
    if (selectedDocId === docId) {
        setSelectedDocId(newDocs[0]?.id || null);
    }
    startTransition(async () => {
        await saveDocuments(newDocs);
    });
  }

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  if (!isClient) {
    return (
      <div className="flex justify-center items-center min-h-screen">
          <Loader2 className="animate-spin h-10 w-10 text-primary" />
      </div>
    );
  }

  const handleDocNameChange = (docId: string, newName: string) => {
    const newDocs = documents.map(d => (d.id === docId ? { ...d, name: newName } : d));
    setDocuments(newDocs);
  };

  const handleDocNameBlur = () => {
    startTransition(async () => {
      await saveDocuments(documents);
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="py-10">
        <div className="container mx-auto max-w-4xl px-4">
          <div className="flex justify-center items-center relative">
            <h1 className="text-4xl font-bold tracking-tight text-center font-headline">
              {t('app.title')}
            </h1>
            <div className="absolute right-0 flex items-center gap-2">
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
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <File className="text-primary" />
                  {t('docManager.title')}
                </div>
                {isPending && <Loader2 className="animate-spin h-5 w-5 text-muted-foreground" />}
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
                        onChange={e => {
                          e.stopPropagation();
                          handleDocNameChange(doc.id, e.target.value);
                        }}
                        onBlur={handleDocNameBlur}
                        className="border-none text-base font-medium focus-visible:ring-0 bg-transparent"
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
                        onChange={(e) => updateSelectedDoc(doc => ({...doc, pdfUrl: e.target.value, pdfDataUri: null, imageUrl: null, cutouts: [], extractedData: []}))}
                        disabled={isLoading || isPending}
                      />
                      <Button
                        onClick={handleConvertToImage}
                        disabled={isLoading || isPending || !selectedDoc.pdfUrl}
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
                        <Button onClick={() => fileInputRef.current?.click()} disabled={isLoading || isPending} variant="outline" className="w-full">
                            {isLoading ? <Loader2 className="animate-spin mr-2" /> : <FileUp className="mr-2" />}
                            {t('step1.buttonFile')}
                        </Button>
                    </div>
                </CardContent>
              </Card>

              {/* Step 2: Define Cutouts */}
              {selectedDoc.imageUrl && (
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
                      setCutouts={setCutouts}
                      disabled={isExtracting || isPending}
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
                      disabled={isExtracting || isPending || selectedDoc.cutouts.length === 0}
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
              )}
              
              {selectedDoc.pdfDataUri && !selectedDoc.imageUrl && !isLoading && (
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
              )}

              {/* Step 3: Extracted Data */}
              {selectedDoc.extractedData && selectedDoc.extractedData.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="text-primary" />
                      {t('step3.title')}
                    </CardTitle>
                    <CardDescription>{t('step3.description')}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {selectedDoc.extractedData.map((cutoutData) => {
                      if (!cutoutData.values || cutoutData.values.length === 0) return null;
                      const cutoutName = selectedDoc.cutouts.find((c, i) => i === cutoutData.cutoutIndex)?.name || `Cutout ${cutoutData.cutoutIndex + 1}`;
                      return (
                      <div key={cutoutData.cutoutIndex}>
                         <h3 className="text-lg font-semibold mb-2">{t('step3.valuesTitle', { name: cutoutName })}</h3>
                        
                         <div className="rounded-md border">
                           <Table>
                             <TableHeader>
                               <TableRow>
                                 <TableHead className="w-[100px]">{t('step3.publishHeader')}</TableHead>
                                 <TableHead>{t('step3.valueHeader')}</TableHead>
                                 <TableHead>{t('step3.topicHeader')}</TableHead>
                               </TableRow>
                             </TableHeader>
                             <TableBody>
                               {cutoutData.values.map((value) => (
                                 <TableRow key={value.id}>
                                   <TableCell>
                                     <Checkbox
                                        disabled={isPending}
                                        checked={value.publish}
                                        onCheckedChange={(checked) => handlePublishChange(cutoutData.cutoutIndex, value.id, !!checked)}
                                     />
                                   </TableCell>
                                   <TableCell className="font-medium">{value.value}</TableCell>
                                   <TableCell>
                                     <Input 
                                        disabled={isPending}
                                        value={value.topic}
                                        onChange={(e) => handleTopicChange(cutoutData.cutoutIndex, value.id, e.target.value)}
                                     />
                                   </TableCell>
                                 </TableRow>
                               ))}
                             </TableBody>
                           </Table>
                         </div>
                        {cutoutData.cutoutIndex < selectedDoc.extractedData.length - 1 && <Separator className="mt-6" />}
                      </div>
                    )})}
                  </CardContent>
                </Card>
              )}
              
              {selectedDoc.extractedData && selectedDoc.extractedData.length > 0 && (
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
                          <Label htmlFor="time">{t('step4.timeLabel')}</Label>
                           <Input
                              id="time"
                              type="time"
                              disabled={isPending}
                              value={selectedDoc.schedule.time}
                              onChange={(e) =>
                                updateSelectedDoc(doc => ({...doc, schedule: {...doc.schedule, time: e.target.value}}))
                              }
                              className="w-full"
                            />
                        </div>
                         <div className="space-y-2 self-end">
                            <div className="flex items-center space-x-2">
                               <Checkbox
                                id="first-day"
                                disabled={isPending}
                                checked={selectedDoc.schedule.isFirstDayOfMonth}
                                onCheckedChange={(checked) => 
                                  updateSelectedDoc(doc => ({...doc, schedule: {...doc.schedule, isFirstDayOfMonth: !!checked}}))
                                }
                              />
                              <Label htmlFor="first-day" className="font-normal">{t('step4.firstDayOfMonth')}</Label>
                            </div>
                             <div className="flex items-center space-x-2">
                               <Checkbox
                                id="last-day"
                                disabled={isPending}
                                checked={selectedDoc.schedule.isLastDayOfMonth}
                                onCheckedChange={(checked) => 
                                  updateSelectedDoc(doc => ({...doc, schedule: {...doc.schedule, isLastDayOfMonth: !!checked}}))
                                }
                              />
                              <Label htmlFor="last-day" className="font-normal">{t('step4.lastDayOfMonth')}</Label>
                            </div>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>{t('step4.weekdaysLabel')}</Label>
                        <div className="flex flex-wrap gap-4">
                          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                            <div key={day} className="flex items-center space-x-2">
                              <Checkbox
                                id={`weekday-${day}`}
                                disabled={isPending}
                                checked={selectedDoc.schedule.weekdays.includes(day)}
                                onCheckedChange={(checked) => handleWeekdayChange(day, !!checked)}
                              />
                              <Label htmlFor={`weekday-${day}`} className="font-normal">{t(`weekdays.${day.toLowerCase()}`)}</Label>
                            </div>
                          ))}
                        </div>
                      </div>
                       <div className="text-sm text-muted-foreground pt-2">
                        {t('step4.descriptionDetail')}
                      </div>
                    </CardContent>
                    <CardFooter className="flex justify-end">
                      <Button onClick={handleSaveAndSchedule} disabled={isPending} className="w-full md:w-auto">
                        {isPending ? <Loader2 className="animate-spin mr-2" /> : <Save className="mr-2" />}
                        {t('step4.button')}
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

    

    