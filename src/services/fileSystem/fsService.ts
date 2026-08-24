import JSZip from 'jszip';
import { FileItem } from '../../types/ide';
import { getLanguageFromPath } from '../../utils/languageDetector';

export const FsService = {
  findFileById(files: FileItem[], id: string): FileItem | null {
    for (const file of files) {
      if (file.id === id) return file;
      if (file.isFolder && file.children) {
        const found = this.findFileById(file.children, id);
        if (found) return found;
      }
    }
    return null;
  },

  findFileByPath(files: FileItem[], path: string): FileItem | null {
    for (const file of files) {
      if (file.path === path) return file;
      if (file.isFolder && file.children) {
        const found = this.findFileByPath(file.children, path);
        if (found) return found;
      }
    }
    return null;
  },

  getAllFilesFlat(files: FileItem[]): FileItem[] {
    const result: FileItem[] = [];
    const traverse = (list: FileItem[]) => {
      for (const item of list) {
        if (!item.isFolder) {
          result.push(item);
        } else if (item.children) {
          traverse(item.children);
        }
      }
    };
    traverse(files);
    return result;
  },

  // Create or overwrite a file at a given path, auto-creating parent folders.
  writeFileAtPath(files: FileItem[], path: string, content: string): { files: FileItem[]; fileId: string } {
    const parts = path.split('/').filter(Boolean);
    if (parts.length === 0) return { files, fileId: '' };

    const fileName = parts[parts.length - 1];
    let working = files;
    let parentId: string | null = null;
    let currentPath = '';

    for (const folderName of parts.slice(0, -1)) {
      currentPath = currentPath ? `${currentPath}/${folderName}` : folderName;
      const existing = this.findFileByPath(working, currentPath);
      if (existing && existing.isFolder) {
        parentId = existing.id;
      } else {
        const folderId = 'f_' + Math.random().toString(36).substring(2, 9);
        const newFolder: FileItem = {
          id: folderId,
          name: folderName,
          path: currentPath,
          content: '',
          isFolder: true,
          isOpen: true,
          children: []
        };
        working = this.addFileToFolder(working, parentId, newFolder);
        parentId = folderId;
      }
    }

    const existingFile = this.findFileByPath(working, path);
    if (existingFile && !existingFile.isFolder) {
      return {
        files: this.updateFileContent(working, existingFile.id, content),
        fileId: existingFile.id
      };
    }

    const newId = 'f_' + Math.random().toString(36).substring(2, 9);
    const newFile: FileItem = {
      id: newId,
      name: fileName,
      path,
      content,
      isFolder: false,
      language: getLanguageFromPath(path)
    };
    return { files: this.addFileToFolder(working, parentId, newFile), fileId: newId };
  },

  updateFileContent(files: FileItem[], fileId: string, newContent: string): FileItem[] {
    return files.map(file => {
      if (file.id === fileId) {
        return { ...file, content: newContent, isDirty: false };
      }
      if (file.isFolder && file.children) {
        return {
          ...file,
          children: this.updateFileContent(file.children, fileId, newContent)
        };
      }
      return file;
    });
  },

  addFileToFolder(files: FileItem[], parentFolderId: string | null, newFile: FileItem): FileItem[] {
    if (!parentFolderId) {
      return [...files, newFile];
    }
    return files.map(file => {
      if (file.id === parentFolderId && file.isFolder) {
        return {
          ...file,
          isOpen: true,
          children: [...(file.children || []), newFile]
        };
      }
      if (file.isFolder && file.children) {
        return {
          ...file,
          children: this.addFileToFolder(file.children, parentFolderId, newFile)
        };
      }
      return file;
    });
  },

  deleteFile(files: FileItem[], fileId: string): FileItem[] {
    return files
      .filter(file => file.id !== fileId)
      .map(file => {
        if (file.isFolder && file.children) {
          return {
            ...file,
            children: this.deleteFile(file.children, fileId)
          };
        }
        return file;
      });
  },

  renameFile(files: FileItem[], fileId: string, newName: string): FileItem[] {
    return files.map(file => {
      if (file.id === fileId) {
        const parts = file.path.split('/');
        parts[parts.length - 1] = newName;
        const newPath = parts.join('/');
        return {
          ...file,
          name: newName,
          path: newPath,
          language: file.isFolder ? undefined : getLanguageFromPath(newPath)
        };
      }
      if (file.isFolder && file.children) {
        return {
          ...file,
          children: this.renameFile(file.children, fileId, newName)
        };
      }
      return file;
    });
  },

  toggleFolder(files: FileItem[], folderId: string): FileItem[] {
    return files.map(file => {
      if (file.id === folderId) {
        return { ...file, isOpen: !file.isOpen };
      }
      if (file.isFolder && file.children) {
        return {
          ...file,
          children: this.toggleFolder(file.children, folderId)
        };
      }
      return file;
    });
  },

  // Export workspace as ZIP
  async exportAsZip(files: FileItem[], zipName = 'workspace.zip'): Promise<void> {
    const zip = new JSZip();

    const addToZip = (items: FileItem[], currentFolder: JSZip) => {
      for (const item of items) {
        if (item.isFolder) {
          const folder = currentFolder.folder(item.name);
          if (folder && item.children) {
            addToZip(item.children, folder);
          }
        } else {
          currentFolder.file(item.name, item.content);
        }
      }
    };

    addToZip(files, zip);
    const blob = await zip.generateAsync({ type: 'blob' });
    
    // Trigger download in browser
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  // Import ZIP archive into workspace
  async importZip(zipFile: File): Promise<FileItem[]> {
    const zip = await JSZip.loadAsync(zipFile);
    const result: FileItem[] = [];
    const folderMap = new Map<string, FileItem>();

    // Sort entries to process directories and files
    const entries: { path: string; isDir: boolean; entry: JSZip.JSZipObject }[] = [];
    zip.forEach((relativePath, entry) => {
      // Ignore __MACOSX and hidden metadata
      if (relativePath.startsWith('__MACOSX') || relativePath.includes('/.DS_Store')) return;
      entries.push({
        path: relativePath.replace(/\/$/, ''),
        isDir: entry.dir,
        entry
      });
    });

    for (const item of entries) {
      const parts = item.path.split('/');
      const name = parts[parts.length - 1];
      if (!name) continue;

      const id = 'zip_' + Math.random().toString(36).substring(2, 9);
      
      if (item.isDir) {
        const folderItem: FileItem = {
          id,
          name,
          path: item.path,
          content: '',
          isFolder: true,
          isOpen: true,
          children: []
        };
        folderMap.set(item.path, folderItem);

        if (parts.length === 1) {
          result.push(folderItem);
        } else {
          const parentPath = parts.slice(0, -1).join('/');
          const parent = folderMap.get(parentPath);
          if (parent && parent.children) {
            parent.children.push(folderItem);
          } else {
            result.push(folderItem);
          }
        }
      } else {
        const content = await item.entry.async('string');
        const fileItem: FileItem = {
          id,
          name,
          path: item.path,
          content,
          isFolder: false,
          language: getLanguageFromPath(name)
        };

        if (parts.length === 1) {
          result.push(fileItem);
        } else {
          const parentPath = parts.slice(0, -1).join('/');
          const parent = folderMap.get(parentPath);
          if (parent && parent.children) {
            parent.children.push(fileItem);
          } else {
            result.push(fileItem);
          }
        }
      }
    }

    return result.length > 0 ? result : [];
  },

  // Read uploaded files from input element
  async readUploadedFiles(fileList: FileList): Promise<FileItem[]> {
    const result: FileItem[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const content = await file.text();
      const relativePath = (file as any).webkitRelativePath || file.name;
      result.push({
        id: 'up_' + Math.random().toString(36).substring(2, 9),
        name: file.name,
        path: relativePath,
        content,
        isFolder: false,
        language: getLanguageFromPath(file.name)
      });
    }
    return result;
  },


  // Native Browser File System Access API
  async openLocalDirectory(): Promise<FileItem[]> {
    if (!('showDirectoryPicker' in window)) {
      throw new Error('Your browser does not support the File System Access API. Please use Google Chrome, Microsoft Edge, or Opera.');
    }

    // @ts-ignore
    const dirHandle = await window.showDirectoryPicker();
    const result: FileItem[] = [];

    const processHandle = async (handle: any, currentPath = ''): Promise<FileItem> => {
      const isDir = handle.kind === 'directory';
      const itemPath = currentPath ? `${currentPath}/${handle.name}` : handle.name;
      const id = 'fs_' + Math.random().toString(36).substring(2, 10);

      if (isDir) {
        const children: FileItem[] = [];
        // @ts-ignore
        for await (const entry of handle.values()) {
          // Skip node_modules and .git for performance
          if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.next' || entry.name === 'dist') {
            continue;
          }
          const childItem = await processHandle(entry, itemPath);
          children.push(childItem);
        }

        // Sort folders first, then files alphabetically
        children.sort((a, b) => {
          if (a.isFolder === b.isFolder) return a.name.localeCompare(b.name);
          return a.isFolder ? -1 : 1;
        });

        return {
          id,
          name: handle.name,
          path: itemPath,
          content: '',
          isFolder: true,
          isOpen: false,
          children,
          handle
        };
      } else {
        const file = await handle.getFile();
        const content = await file.text();
        return {
          id,
          name: handle.name,
          path: itemPath,
          content,
          isFolder: false,
          language: getLanguageFromPath(handle.name),
          handle
        };
      }
    };

    // @ts-ignore
    for await (const entry of dirHandle.values()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') {
        continue;
      }
      const item = await processHandle(entry, '');
      result.push(item);
    }

    result.sort((a, b) => {
      if (a.isFolder === b.isFolder) return a.name.localeCompare(b.name);
      return a.isFolder ? -1 : 1;
    });

    return result;
  },

  // Save back to native handle if opened from local folder
  async saveToNativeFile(handle: any, content: string): Promise<void> {
    if (!handle || !handle.createWritable) return;
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
  }
};
