"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TopicSchema, type TopicFormValues } from "@/lib/validations";
import { useLanguage } from "@/lib/i18n";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface TopicFormProps {
  onSubmitSuccess: (values: TopicFormValues) => void;
  onCancel?: () => void;
}

export function TopicForm({ onSubmitSuccess, onCancel }: TopicFormProps) {
  const { isEn } = useLanguage();
  const form = useForm<TopicFormValues>({
    resolver: zodResolver(TopicSchema),
    defaultValues: {
      title: "",
    },
  });

  const handleSubmit = (values: TopicFormValues) => {
    console.log("New PA Topic Form Submitted:", values);
    onSubmitSuccess(values);
    form.reset();
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="space-y-4 pt-2"
      >
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-slate-300">
                {isEn ? "Topic Title" : "Konu Başlığı"}
              </FormLabel>
              <FormControl>
                <Input
                  placeholder={
                    isEn
                      ? "e.g., TraderSF_Imbalance Setup, 200-SMA Strategies"
                      : "Örn: TraderSF_Imbalance Kurulumu, 200-SMA Stratejileri"
                  }
                  className="bg-slate-950 border-slate-800 text-slate-100 placeholder:text-slate-600 focus-visible:border-emerald-500"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800/80">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              {isEn ? "Cancel" : "İptal"}
            </Button>
          )}
          <Button
            type="submit"
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold cursor-pointer"
          >
            {isEn ? "Add Topic" : "Konu Ekle"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
