// fileUtils 단위 테스트
import * as fs from 'fs';
import { sanitizeFileName, generateResumeFileName } from '../../src/utils/fileUtils';

describe('fileUtils', () => {
  describe('sanitizeFileName', () => {
    it('특수문자를 제거해야 한다', () => {
      expect(sanitizeFileName('Hello<World>')).toBe('HelloWorld');
    });

    it('공백을 _로 변환해야 한다', () => {
      expect(sanitizeFileName('Hello World')).toBe('Hello_World');
    });

    it('Windows 금지 문자를 모두 제거해야 한다', () => {
      expect(sanitizeFileName('file:name/path\\test')).toBe('filenamepathtest');
    });

    it('정상 문자열은 그대로 반환해야 한다', () => {
      expect(sanitizeFileName('Google')).toBe('Google');
    });

    it('빈 문자열도 처리해야 한다', () => {
      expect(sanitizeFileName('')).toBe('');
    });
  });

  describe('generateResumeFileName', () => {
    it('회사명과 날짜 형식의 파일명을 생성해야 한다', () => {
      const fileName = generateResumeFileName('Google');
      // Resume_Google_YYYYMMDD.pdf 형식
      expect(fileName).toMatch(/^Resume_Google_\d{8}\.pdf$/);
    });

    it('특수문자가 있는 회사명도 처리해야 한다', () => {
      const fileName = generateResumeFileName('My Company');
      expect(fileName).toMatch(/^Resume_My_Company_\d{8}\.pdf$/);
    });
  });
});
