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
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';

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

export default function Home() {
  const { t, setLanguage, language } = useTranslation();
  const { toast } = useToast();

  const [pdfUrl, setPdfUrl] = useLocalStorage('pdfUrl', '');
  const [imageUrl, setImageUrl] = useLocalStorage<string | null>(
    'imageUrl',
    null
  );
  const [cutouts, setCutouts] = useLocalStorage<Cutout[]>('cutouts', []);
  const [extractedTables, setExtractedTables] = useLocalStorage<
    ExtractedTable[]
  >('extractedTables', []);
  const [schedule, setSchedule] = useLocalStorage<Schedule>('schedule', {
    interval: 1,
    unit: 'hours',
    weekdays: [],
    monthDays: '',
  });
  const [mqttConfig, setMqttConfig] = useLocalStorage<MqttConfig>(
    'mqttConfig',
    { host: '', port: '1883', user: '' }
  );

  const [isLoading, setIsLoading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);

  const docImage = PlaceHolderImages.find((img) => img.id === 'doc-preview');

  useEffect(() => {
    document.title = t('app.title');
  }, [t, language]);

  const handleConvertToImage = () => {
    if (!pdfUrl) {
      toast({
        variant: 'destructive',
        title: t('error.title'),
        description: t('error.pdfUrlRequired'),
      });
      return;
    }
    setIsLoading(true);
    setTimeout(() => {
      setImageUrl(docImage?.imageUrl ?? null);
      setCutouts([]);
      setExtractedTables([]);
      setIsLoading(false);
      toast({
        title: t('success.title'),
        description: t('success.pdfConverted'),
      });
    }, 1500);
  };

  const handleExtractText = () => {
    if (cutouts.length === 0) {
      toast({
        variant: 'destructive',
        title: t('error.title'),
        description: t('error.noCutouts'),
      });
      return;
    }
    setIsExtracting(true);
    setTimeout(() => {
      const newTables = cutouts.map((_, index) => ({
        cutoutIndex: index,
        text: t('placeholder.extractedText', { index: index + 1 }),
        mqttTopic: `pdf-scraper/document-1/table-${index + 1}`,
      }));
      setExtractedTables(newTables);
      setIsExtracting(false);
      toast({
        title: t('success.title'),
        description: t('success.textExtracted'),
      });
    }, 2000);
  };

  const handleTopicChange = (index: number, newTopic: string) => {
    const updatedTables = [...extractedTables];
    updatedTables[index].mqttTopic = newTopic;
    setExtractedTables(updatedTables);
  };

  const handleWeekdayChange = (day: string, checked: boolean) => {
    setSchedule((prev) => ({
      ...prev,
      weekdays: checked
        ? [...prev.weekdays, day]
        : prev.weekdays.filter((d) => d !== day),
    }));
  };
  
  const handleSaveAndSchedule = () => {
    toast({
        title: t('success.scheduleSavedTitle'),
        description: t('success.scheduleSavedDescription'),
    });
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
                  placeholder={t('step1.placeholder')}
                  value={pdfUrl}
                  onChange={(e) => setPdfUrl(e.target.value)}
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
                    t('step1.button')
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Define Cutouts */}
          {imageUrl && (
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
                  imageUrl={imageUrl}
                  cutouts={cutouts}
                  setCutouts={setCutouts}
                  disabled={isExtracting}
                />
              </CardContent>
              <CardFooter className="flex-col items-stretch gap-4 md:flex-row md:justify-end">
                 {cutouts.length > 0 && (
                  <p className="text-sm text-muted-foreground self-center mr-auto">
                    {t('step2.cutoutsDefined', { count: cutouts.length })}
                  </p>
                 )}
                <Button
                  onClick={handleExtractText}
                  disabled={isExtracting || cutouts.length === 0}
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

          {/* Step 3: Extracted Data */}
          {extractedTables.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="text-primary" />
                  {t('step3.title')}
                </CardTitle>
                <CardDescription>{t('step3.description')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {extractedTables.map((table, index) => (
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
                    {index < extractedTables.length - 1 && <Separator className="mt-6" />}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          
          {extractedTables.length > 0 && (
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
                          value={schedule.interval}
                          onChange={(e) =>
                            setSchedule((s) => ({ ...s, interval: Math.max(1, parseInt(e.target.value, 10) || 1) }))
                          }
                          className="w-24"
                        />
                        <Select
                          value={schedule.unit}
                          onValueChange={(value) =>
                            setSchedule((s) => ({ ...s, unit: value as Schedule['unit'] }))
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
                          value={schedule.monthDays}
                          onChange={(e) =>
                            setSchedule((s) => ({ ...s, monthDays: e.target.value }))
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
                            checked={schedule.weekdays.includes(day)}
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
        </div>
      </main>
    </div>
  );
}
